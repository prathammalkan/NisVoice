import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { isNativeApp } from '../native/platform.ts';
import {
  decryptSyncPayload,
  deriveSyncAesKey,
  encryptSyncPayload,
  generateEncryptionSalt,
  sanitizeParsedJsonTree,
} from '../security.ts';
import {
  CaptureDropSchema,
  IouEntrySchema,
  RecurringEventSchema,
  ReminderEntrySchema,
  SpendEntrySchema,
  SyncEncryptedItemSchema,
  TripGroupSchema,
  VaultNoteSchema,
} from '../schemas.ts';
import type { NisVoiceSnapshot } from '../storage.ts';
import { stripNotificationIdsForTransport } from '../store.ts';
import type {
  CaptureDrop,
  IouEntry,
  RecurringEvent,
  ReminderEntry,
  SpendEntry,
  TripGroup,
  VaultNote,
} from '../types.ts';

export interface CloudSyncStatus {
  configured: boolean;
  mode: 'local-only' | 'supabase-ready';
  email: string | null;
  userId: string | null;
}

export interface PulledCloudItems {
  spends: SpendEntry[];
  ious: IouEntry[];
  reminders: ReminderEntry[];
  notes: VaultNote[];
  drops: CaptureDrop[];
  tripGroups: TripGroup[];
  recurringEvents: RecurringEvent[];
  deletedIds: string[];
}

let cachedClient: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient | null> | null = null;

function getSupabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== 'https:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      return null;
    }
  } catch {
    return null;
  }
  return { url, key };
}

export function isCloudSyncConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  const env = getSupabaseEnv();
  if (!env) return null;
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) => {
        cachedClient = createClient(env.url, env.key, {
          auth: {
            flowType: 'pkce',
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: true,
          },
        });
        return cachedClient;
      })
      .catch(() => {
        clientPromise = null;
        return null;
      });
  }
  return clientPromise;
}

export async function getCloudSyncStatus(): Promise<CloudSyncStatus> {
  const client = await getSupabaseClient();
  if (!client) {
    return {
      configured: false,
      mode: 'local-only',
      email: null,
      userId: null,
    };
  }

  try {
    const { data } = await client.auth.getSession();
    return {
      configured: true,
      mode: 'supabase-ready',
      email: data.session?.user?.email ?? null,
      userId: data.session?.user?.id ?? null,
    };
  } catch {
    return {
      configured: true,
      mode: 'supabase-ready',
      email: null,
      userId: null,
    };
  }
}

export function subscribeCloudAuth(
  onAuthChange: (status: CloudSyncStatus) => void
): () => void {
  let unsubscribed = false;
  let subscription: { unsubscribe: () => void } | null = null;

  void getSupabaseClient().then((client) => {
    if (!client || unsubscribed) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      onAuthChange({
        configured: true,
        mode: 'supabase-ready',
        email: session?.user?.email ?? null,
        userId: session?.user?.id ?? null,
      });
    });
    subscription = data.subscription;
  });

  return () => {
    unsubscribed = true;
    subscription?.unsubscribe();
  };
}

export function attachNativeOAuthCallbackListener(
  onSignedIn?: (email: string | null) => void
): () => void {
  if (!isNativeApp() || !isCloudSyncConfigured()) return () => {};
  let cancelled = false;
  let handlePromise: ReturnType<typeof App.addListener> | null = null;

  void getSupabaseClient().then((client) => {
    if (!client || cancelled) return;
    handlePromise = App.addListener('appUrlOpen', async ({ url }) => {
      if (!url) return;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'nisvoice:' || parsed.hostname !== 'auth-callback') {
          return;
        }
        const code = parsed.searchParams.get('code');
        if (code && code.length <= 512) {
          const { data } = await client.auth.exchangeCodeForSession(code);
          onSignedIn?.(data.session?.user?.email ?? null);
        }
      } catch {
        // Ignore invalid or expired callback URL
      } finally {
        await Browser.close().catch(() => {});
      }
    });
  });

  return () => {
    cancelled = true;
    void handlePromise?.then((h) => h.remove()).catch(() => {});
  };
}

export async function signInWithGoogleForSync(redirectPath = '/'): Promise<{
  ok: boolean;
  message: string;
}> {
  const client = await getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      message:
        'Supabase & Google Auth are not configured yet. Your data stays 100% safe locally until NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are set.',
    };
  }

  if (isNativeApp()) {
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: 'nisvoice://auth-callback',
        skipBrowserRedirect: true,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    });
    if (error || !data?.url) {
      return { ok: false, message: error?.message ?? 'Could not start Google Sign-In.' };
    }
    try {
      const parsedAuthUrl = new URL(data.url);
      if (parsedAuthUrl.protocol !== 'https:') {
        return { ok: false, message: 'Blocked insecure OAuth redirect URL.' };
      }
    } catch {
      return { ok: false, message: 'Malformed OAuth redirect URL.' };
    }
    await Browser.open({ url: data.url, toolbarColor: '#1648F5' });
    return { ok: true, message: 'Complete Google Sign-In in the secure browser window…' };
  }

  const safeRedirectPath =
    redirectPath.startsWith('/') && !redirectPath.startsWith('//')
      ? redirectPath
      : '/';
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}${safeRedirectPath}`
      : undefined;

  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent',
      },
    },
  });

  if (error) {
    return { ok: false, message: error.message };
  }
  return { ok: true, message: 'Redirecting to Google Sign-In…' };
}

export async function signOutCloudSync(): Promise<void> {
  const client = await getSupabaseClient();
  if (!client) return;
  await client.auth.signOut().catch(() => {});
}

export async function validatePulledCloudRows(
  rows: Array<{
    item_id: string;
    item_type: string;
    payload: unknown;
    deleted_at: string | null;
  }>,
  decryptOptions?: { passphrase: string; salt: string }
): Promise<PulledCloudItems> {
  const spends: SpendEntry[] = [];
  const ious: IouEntry[] = [];
  const reminders: ReminderEntry[] = [];
  const notes: VaultNote[] = [];
  const drops: CaptureDrop[] = [];
  const tripGroups: TripGroup[] = [];
  const recurringEvents: RecurringEvent[] = [];
  const deletedIds: string[] = [];

  let syncKey: CryptoKey | null = null;
  let decryptMismatchCount = 0;

  for (const row of rows) {
    if (row.deleted_at) {
      deletedIds.push(row.item_id);
      continue;
    }

    let rawPayload = row.payload;
    const encryptedCheck = SyncEncryptedItemSchema.safeParse(rawPayload);
    if (encryptedCheck.success) {
      if (!decryptOptions?.passphrase || decryptOptions.passphrase.length < 8) {
        throw new Error(
          'Encrypted cloud data detected. Enter your 8+ char Cloud E2EE Sync Passphrase to decrypt.'
        );
      }
      if (!syncKey) {
        syncKey = await deriveSyncAesKey(decryptOptions.passphrase, decryptOptions.salt);
      }
      try {
        rawPayload = await decryptSyncPayload(encryptedCheck.data, syncKey);
      } catch {
        decryptMismatchCount += 1;
        continue;
      }
    }

    const cleanPayload = sanitizeParsedJsonTree(rawPayload);
    if (row.item_type === 'spend') {
      const parsed = SpendEntrySchema.safeParse(cleanPayload);
      if (parsed.success) spends.push(parsed.data);
    } else if (row.item_type === 'iou') {
      const parsed = IouEntrySchema.safeParse(cleanPayload);
      if (parsed.success) ious.push(parsed.data);
    } else if (row.item_type === 'reminder') {
      const parsed = ReminderEntrySchema.safeParse(cleanPayload);
      if (parsed.success) reminders.push(parsed.data);
    } else if (row.item_type === 'note') {
      const parsed = VaultNoteSchema.safeParse(cleanPayload);
      if (parsed.success) notes.push(parsed.data);
    } else if (row.item_type === 'drop') {
      const parsed = CaptureDropSchema.safeParse(cleanPayload);
      if (parsed.success) drops.push(parsed.data);
    } else if (row.item_type === 'trip_group') {
      const parsed = TripGroupSchema.safeParse(cleanPayload);
      if (parsed.success) tripGroups.push(parsed.data);
    } else if (row.item_type === 'recurring') {
      const parsed = RecurringEventSchema.safeParse(cleanPayload);
      if (parsed.success) recurringEvents.push(parsed.data);
    }
  }

  if (decryptMismatchCount > 0 && spends.length + ious.length + reminders.length + notes.length + drops.length + tripGroups.length + recurringEvents.length === 0) {
    throw new Error('Cloud E2EE Sync Passphrase did not match encrypted cloud items.');
  }

  return {
    spends,
    ious,
    reminders,
    notes,
    drops,
    tripGroups,
    recurringEvents,
    deletedIds,
  };
}

export async function ensureUserSyncSalt(
  client: Pick<SupabaseClient, 'from'>,
  userId: string
): Promise<string> {
  const { data, error } = await client
    .from('nisvoice_profiles')
    .select('encryption_salt')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Failed to read cloud encryption salt.');
  }

  const existing = (data as { encryption_salt?: string | null } | null)?.encryption_salt;
  if (typeof existing === 'string' && existing.length >= 12) {
    return existing;
  }
  if (typeof existing === 'string' && existing.length > 0) {
    throw new Error('Existing cloud encryption salt is malformed; aborting to avoid data loss.');
  }

  const freshSalt = generateEncryptionSalt();
  if (data === null) {
    const { error: insertErr } = await client
      .from('nisvoice_profiles')
      .upsert(
        { user_id: userId, encryption_salt: freshSalt },
        { onConflict: 'user_id', ignoreDuplicates: true }
      );
    if (insertErr) {
      throw new Error(insertErr.message);
    }
  } else {
    // Profile row existed without an encryption_salt yet: claim only while NULL
    const { error: updateErr } = await client
      .from('nisvoice_profiles')
      .update({ encryption_salt: freshSalt })
      .eq('user_id', userId)
      .is('encryption_salt', null);
    if (updateErr) {
      throw new Error(updateErr.message);
    }
  }

  const { data: confirmed, error: confirmErr } = await client
    .from('nisvoice_profiles')
    .select('encryption_salt')
    .eq('user_id', userId)
    .maybeSingle();

  if (confirmErr) {
    throw new Error(confirmErr.message || 'Failed to confirm cloud encryption salt.');
  }

  const canonicalSalt = (confirmed as { encryption_salt?: string | null } | null)?.encryption_salt;
  if (typeof canonicalSalt === 'string' && canonicalSalt.length >= 12) {
    return canonicalSalt;
  }
  throw new Error('Unable to initialize canonical cloud encryption salt.');
}

export async function pushSnapshotToSupabase(
  snapshot: NisVoiceSnapshot
): Promise<{ syncedCount: number; error?: string }> {
  const client = await getSupabaseClient();
  if (!client) {
    return { syncedCount: 0, error: 'Cloud sync not connected yet.' };
  }

  const passphrase = snapshot.settings.cloudSyncPassphrase?.trim() ?? '';
  if (passphrase.length < 8) {
    return {
      syncedCount: 0,
      error: 'Set an 8+ char Cloud E2EE Sync Passphrase first so cloud rows stay zero-knowledge.',
    };
  }

  const { data: sessionData } = await client.auth.getSession();
  const session: Session | null = sessionData.session;
  if (!session?.user?.id) {
    return { syncedCount: 0, error: 'Sign in with Google first to sync.' };
  }

  const userId = session.user.id;
  let syncKey: CryptoKey;
  try {
    const salt = await ensureUserSyncSalt(client, userId);
    syncKey = await deriveSyncAesKey(passphrase, salt);
  } catch (err) {
    return {
      syncedCount: 0,
      error: err instanceof Error ? err.message : 'Failed to initialize E2EE sync key.',
    };
  }

  const rawEntries: Array<{
    item_id: string;
    item_type:
      | 'spend'
      | 'iou'
      | 'reminder'
      | 'note'
      | 'drop'
      | 'trip_group'
      | 'recurring';
    rawItem: unknown;
    client_updated_at: string;
  }> = [
    ...snapshot.spends.map((s) => ({
      item_id: s.id,
      item_type: 'spend' as const,
      rawItem: s,
      client_updated_at: s.updatedAt ?? s.occurredAt,
    })),
    ...snapshot.ious.map((i) => ({
      item_id: i.id,
      item_type: 'iou' as const,
      rawItem: i,
      client_updated_at: i.updatedAt ?? i.settledAt ?? i.createdAt,
    })),
    ...snapshot.reminders.map((r) => ({
      item_id: r.id,
      item_type: 'reminder' as const,
      rawItem: stripNotificationIdsForTransport(r),
      client_updated_at: r.updatedAt ?? r.completedAt ?? r.createdAt,
    })),
    ...snapshot.notes.map((n) => ({
      item_id: n.id,
      item_type: 'note' as const,
      rawItem: n,
      client_updated_at: n.updatedAt ?? n.createdAt,
    })),
    ...snapshot.drops.slice(0, 100).map((d) => ({
      item_id: d.id,
      item_type: 'drop' as const,
      rawItem: d,
      client_updated_at: d.updatedAt ?? d.createdAt,
    })),
    ...(snapshot.tripGroups ?? []).map((g) => ({
      item_id: g.id,
      item_type: 'trip_group' as const,
      rawItem: g,
      client_updated_at: g.updatedAt ?? snapshot.updatedAt,
    })),
    ...(snapshot.recurringEvents ?? []).map((ev) => ({
      item_id: ev.id,
      item_type: 'recurring' as const,
      rawItem: stripNotificationIdsForTransport(ev),
      client_updated_at: ev.updatedAt ?? ev.createdAt,
    })),
  ];

  const rows = await Promise.all(
    rawEntries.map(async (entry) => ({
      user_id: userId,
      item_id: entry.item_id,
      item_type: entry.item_type,
      payload: await encryptSyncPayload(entry.rawItem, syncKey),
      client_updated_at: entry.client_updated_at,
      deleted_at: null,
    }))
  );

  const CHUNK_SIZE = 200;
  for (let idx = 0; idx < rows.length; idx += CHUNK_SIZE) {
    const chunk = rows.slice(idx, idx + CHUNK_SIZE);
    const { error } = await client
      .from('nisvoice_items')
      .upsert(chunk, { onConflict: 'user_id,item_id' });

    if (error) {
      return { syncedCount: idx, error: error.message };
    }
  }

  // Push soft-deletion tombstones so removed local items don't resurrect on pull
  const deletedIds = (snapshot.deletedItemIds ?? []).slice(0, 500);
  if (deletedIds.length > 0) {
    const nowIso = new Date().toISOString();
    for (let idx = 0; idx < deletedIds.length; idx += CHUNK_SIZE) {
      const idBatch = deletedIds.slice(idx, idx + CHUNK_SIZE);
      const { error: delErr } = await client
        .from('nisvoice_items')
        .update({ deleted_at: nowIso })
        .eq('user_id', userId)
        .in('item_id', idBatch);
      if (delErr) {
        return { syncedCount: rows.length, error: delErr.message };
      }
    }
  }

  return { syncedCount: rows.length };
}

export async function pullSnapshotFromSupabase(passphrase = ''): Promise<{
  ok: boolean;
  userId?: string;
  items?: PulledCloudItems;
  error?: string;
}> {
  const client = await getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Cloud sync not connected yet.' };
  }

  const { data: sessionData } = await client.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) {
    return { ok: false, error: 'Sign in with Google first to sync.' };
  }

  const PAGE_SIZE = 1000;
  const allRows: Array<{
    item_id: string;
    item_type: string;
    payload: unknown;
    deleted_at: string | null;
  }> = [];

  for (let offset = 0; offset < 50_000; offset += PAGE_SIZE) {
    const { data, error } = await client
      .from('nisvoice_items')
      .select('item_id, item_type, payload, deleted_at')
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      return { ok: false, error: error.message };
    }
    const batch = (data ?? []) as typeof allRows;
    allRows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }

  try {
    let decryptOpts: { passphrase: string; salt: string } | undefined;
    const cleanPass = passphrase.trim();
    if (cleanPass.length >= 8) {
      const salt = await ensureUserSyncSalt(client, userId);
      decryptOpts = { passphrase: cleanPass, salt };
    }
    const validated = await validatePulledCloudRows(allRows, decryptOpts);
    return { ok: true, userId, items: validated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to decrypt synced cloud items.',
    };
  }
}

export async function deleteCloudAccountAndData(): Promise<{
  ok: boolean;
  message: string;
}> {
  const client = await getSupabaseClient();
  if (!client) {
    return { ok: false, message: 'Cloud sync is not configured.' };
  }
  const { data: sessionData } = await client.auth.getSession();
  if (!sessionData.session?.user?.id) {
    return { ok: false, message: 'No active cloud session.' };
  }
  const { error } = await client.rpc('nisvoice_delete_my_account');
  if (error) {
    return { ok: false, message: error.message };
  }
  await client.auth.signOut().catch(() => {});
  return { ok: true, message: 'Cloud account & synced records permanently deleted.' };
}
