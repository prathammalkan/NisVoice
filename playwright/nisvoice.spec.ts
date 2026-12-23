import { expect, test, type Page } from "@playwright/test";

async function openAppRoot(page: Page) {
  await page.goto("/");
  const ready = page
    .locator('[data-testid="onboarding-walkthrough"], [data-testid="capture-screen"]')
    .first();
  await ready.waitFor({ state: "visible" });
  const skipBtn = page.getByTestId("onboarding-skip-btn");
  if (await skipBtn.isVisible()) {
    await skipBtn.click();
    await expect(page.getByTestId("capture-screen")).toBeVisible();
  }
}

test.describe("NisVoice pre-release E2E suite", () => {
  test("Capture happy path splits multi-clause input and persists across reload", async ({
    page,
  }) => {
    await openAppRoot(page);
    const composer = page.getByLabel("Capture note or transaction");
    await composer.fill(
      "Paid 240 petrol via UPI, Aman owes me 800 dinner, gate code 4491 #home"
    );

    const preview = page.getByTestId("live-preview-card");
    await expect(preview).toBeVisible();
    await expect(preview).toContainText("3 / 3 active");

    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("save-celebration")).toContainText("Capture #1 saved");
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();
    await expect(
      page.getByText("Paid 240 petrol via UPI, Aman owes me 800 dinner, gate code 4491 #home")
    ).toBeVisible();
  });

  test("Money tab renders spending, friends, and groups", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByRole("button", { name: /Try a Demo Instead/i }).click();
    await expect(page.getByTestId("nav-tab-money")).toBeVisible();

    await page.getByTestId("nav-tab-money").click();
    await expect(page.getByTestId("money-screen")).toBeVisible();
    await expect(page.getByTestId("money-month-total")).not.toHaveText("₹0");
    await expect(page.getByText(/Categories This Month/i)).toBeVisible();
    await expect(page.getByText(/Recent Activity/i)).toBeVisible();

    // Local Money search filters Recent Activity without leaving Money
    await page.getByTestId("money-search-toggle").click();
    await page.getByLabel("Filter Recent Activity").fill("Zepto");
    await expect(page.getByText("Zepto Fresh Groceries")).toBeVisible();
    await expect(page.getByText("Petrol (HP Pump)")).toHaveCount(0);

    await page.getByRole("button", { name: /^Friends$/i }).click();
    await expect(page.getByText("They Owe You")).toBeVisible();

    await page.getByRole("button", { name: /^Groups$/i }).click();
    await expect(page.getByText(/Who Pays Whom \(Fewest Transfers\)/i)).toBeVisible();
  });

  test("PIN lock and unlock work including at landscape 667x375 viewport", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByLabel("Capture note or transaction").fill("Paid 240 coffee");
    await page.getByTestId("save-drop-btn").click();
    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /^Lock & Backups$/i }).click();

    // Step 1 -> Step 2 mismatch must NOT seal vault and returns to Step 1 with error
    await page.getByLabel("Set 4 to 8 digit Vault PIN").fill("4291");
    await page.getByRole("button", { name: /^Next$/i }).click();
    await page.getByLabel("Confirm 4 to 8 digit Vault PIN").fill("9999");
    await page.getByRole("button", { name: /Enable Lock/i }).click();
    await expect(page.getByText(/PINs did not match/i)).toBeVisible();
    await expect(page.getByText("App Lock Active")).toHaveCount(0);

    // Matching PINs seal vault cleanly and unlock works
    await page.getByLabel("Set 4 to 8 digit Vault PIN").fill("4291");
    await page.getByRole("button", { name: /^Next$/i }).click();
    await page.getByLabel("Confirm 4 to 8 digit Vault PIN").fill("4291");
    await page.getByRole("button", { name: /Enable Lock/i }).click();
    await expect(page.getByText("App Lock Active")).toBeVisible();

    await page.getByRole("button", { name: /Lock Now/i }).click();
    await expect(page.getByTestId("lock-overlay")).toBeVisible();

    await page.setViewportSize({ width: 667, height: 375 });
    for (const digit of ["4", "2", "9", "1"]) {
      const btn = page.getByRole("button", { name: digit, exact: true });
      await btn.scrollIntoViewIfNeeded();
      await expect(btn).toBeVisible();
      await btn.click();
    }

    const unlockBtn = page.getByTestId("unlock-submit-btn");
    await unlockBtn.scrollIntoViewIfNeeded();
    await expect(unlockBtn).toBeEnabled();
    await unlockBtn.click();

    await expect(page.getByTestId("lock-overlay")).toHaveCount(0);
    await expect(page.getByTestId("vault-screen")).toBeVisible();
    await page.getByRole("button", { name: /^Lock & Backups$/i }).click();
    await expect(page.getByText("App Lock Active")).toBeVisible();

    // Disabling PIN must unseal IndexedDB without clearing active workspace data
    await page.getByRole("button", { name: /^Disable$/i }).click();
    await page.getByLabel("Current PIN to disable lock").fill("4291");
    await page.getByRole("button", { name: /^Confirm Disable$/i }).click();
    await expect(page.getByText("App Lock Active")).toHaveCount(0);
    await expect(page.getByLabel("Set 4 to 8 digit Vault PIN")).toBeVisible();

    await page.getByTestId("nav-tab-capture").click();
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();
    await expect(page.getByText("Paid 240 coffee")).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("lock-overlay")).toHaveCount(0);
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();
    await expect(page.getByText("Paid 240 coffee")).toBeVisible();
  });

  test("Edit modal opens, saves sub-1 decimal amounts, and closes via Escape at 667x375", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByLabel("Capture note or transaction").fill("Paid 10 coffee via UPI");
    await page.getByTestId("save-drop-btn").click();
    await page.getByTestId("nav-tab-money").click();

    await page.setViewportSize({ width: 667, height: 375 });
    await page.getByRole("button", { name: "Edit Coffee" }).click();

    const sheet = page.getByTestId("edit-entry-sheet");
    await expect(sheet).toBeVisible();

    const amountInput = page.getByLabel(/Amount/i);
    await amountInput.click();
    await expect(page.getByTestId("edit-amount-keypad")).toBeVisible();
    await amountInput.fill("0.50");
    const saveBtn = page.getByRole("button", { name: /^Save$/i });
    await expect(saveBtn).toBeInViewport();
    await saveBtn.click();

    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId("money-month-total")).toContainText("0.5");

    // Verify Escape closes modal and preserves edit
    await page.getByRole("button", { name: "Edit Coffee" }).click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });

  test("Encrypted .nisvault backup export and import round-trip restores erased data", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page
      .getByLabel("Capture note or transaction")
      .fill("Safe locker pin 9876 #bank");
    await page.getByTestId("save-drop-btn").click();

    await page.getByTestId("nav-tab-vault").click();
    await expect(page.getByText("Safe locker pin 9876 #bank")).toBeVisible();

    await page.getByRole("button", { name: /^Lock & Backups$/i }).click();
    const passphrase = "vault-backup-pass-99";
    await page
      .getByLabel("Vault passphrase for AES-256 export")
      .fill(passphrase);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Encrypted Backup \(\.nisvault\)/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.nisvault$/);

    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    const encryptedBytes = Buffer.concat(chunks);
    expect(encryptedBytes.toString("utf8")).not.toContain("9876");

    // Wipe local workspace cleanly
    await page.getByRole("button", { name: /Erase All Data/i }).click();
    await page.getByRole("button", { name: /Confirm Wipe/i }).click();

    await page.getByRole("button", { name: /^Notes$/i }).click();
    await expect(page.getByText("Safe locker pin 9876 #bank")).toHaveCount(0);

    // Import encrypted backup from Settings -> Advanced -> Backups and verify restored note
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    await expect(advSheet).toBeVisible();
    await advSheet
      .getByLabel("Import .nisvault or .json backup file")
      .setInputFiles({
        name: download.suggestedFilename(),
        mimeType: "application/json",
        buffer: encryptedBytes,
      });

    await advSheet.getByLabel("Backup decryption passphrase").fill(passphrase);
    await advSheet.getByRole("button", { name: "Unlock", exact: true }).click();
    await advSheet.getByRole("button", { name: "Done", exact: true }).click();

    await page.getByRole("button", { name: /^Notes$/i }).click();
    await expect(page.getByText("Safe locker pin 9876 #bank")).toBeVisible();
  });

  test("Privacy, Terms, and unauthenticated Delete Account routes render cleanly", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    for (const route of ["/privacy/", "/terms/", "/delete-account/"]) {
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await expect(page.locator("main h1")).toBeVisible();
    }

    await expect(page.getByLabel("Google Account Email")).toBeVisible();

    await page.goto("/privacy/");
    const privacyText = await page.locator("main").innerText();
    expect(privacyText).toContain("Registered Address: AHMEDABAD , GUJARAT - 380015");
    expect(privacyText).toContain("acknowledge your grievance within 7 days");
    expect(privacyText).toContain("under 18 years of age");
    expect(privacyText).toContain("retained only for as long as necessary");
    expect(privacyText).toContain("nominate another individual");

    await page.goto("/terms/");
    const termsText = await page.locator("main").innerText();
    expect(termsText).toContain("the web or Android application");
    expect(termsText).not.toMatch(/web,\s*Android,\s*or\s*iOS/i);
    expect(termsText).toContain(
      "For full details on your data protection rights, grievance redressal process, and our Grievance Officer's contact information, see our Privacy Policy."
    );

    expect(errors).toEqual([]);
  });

  test("Honors prefers-reduced-motion across transitions and voice bar animations (AUD-029)", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openAppRoot(page);

    const motionCheck = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.className = "animate-voice-bar";
      document.body.appendChild(probe);
      const voiceStyle = getComputedStyle(probe);
      const btn = document.querySelector("button");
      const btnStyle = btn ? getComputedStyle(btn) : null;
      const res = {
        matchesReduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        voiceAnimationName: voiceStyle.animationName,
        btnTransitionSeconds: btnStyle ? parseFloat(btnStyle.transitionDuration) : 0,
      };
      probe.remove();
      return res;
    });

    expect(motionCheck.matchesReduced).toBe(true);
    expect(motionCheck.voiceAnimationName).toBe("none");
    expect(motionCheck.btnTransitionSeconds).toBeLessThanOrEqual(0.001);
  });

  test("Custom 404 page renders cleanly and links back to NisVoice (AUD-032)", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const res = await page.goto("/missing-nisvoice-route/");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: /Return to NisVoice/i }).click();
    const skipBtn = page.getByTestId("onboarding-skip-btn");
    await expect(skipBtn).toBeVisible();
    await skipBtn.click();
    await expect(page.getByTestId("capture-screen")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Deletes move inside EditEntrySheet and 5s Undo toast restores deleted/settled state (FINAL-01)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page
      .getByLabel("Capture note or transaction")
      .fill("Paid 100 chai, Paid 250 coffee, Aman owes me 400 lunch, safe pin 9911 #home");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("save-celebration")).toBeVisible();

    // Spend & IOU rows no longer have standalone Trash2 delete buttons; delete lives in EditEntrySheet
    await page.getByTestId("nav-tab-money").click();
    await expect(page.getByRole("button", { name: "Delete Coffee" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Edit Coffee" })).toBeVisible();
    await page.getByRole("button", { name: "Edit Coffee" }).click();
    await page.getByTestId("edit-delete-entry-btn").click();
    await expect(page.getByTestId("edit-entry-sheet")).toHaveCount(0);
    await expect(page.getByText("Coffee", { exact: true })).toHaveCount(0);

    // Tapping Undo within 5s restores Coffee cleanly
    await page.getByTestId("toast-undo-btn").click();
    await expect(page.getByText("Coffee", { exact: true })).toBeVisible();

    // Settle carries a 5s Undo toast and moves items to collapsible Settled History
    await page.getByRole("button", { name: /^Friends$/i }).click();
    await expect(page.getByRole("button", { name: /Delete split with Aman/i })).toHaveCount(0);
    await page.getByRole("button", { name: /^Settle$/i }).click();
    await expect(page.getByText("All squared up")).toBeVisible();
    await expect(page.getByRole("button", { name: /Settled History \(1\)/i })).toBeVisible();
    await page.getByTestId("toast-undo-btn").click();
    await expect(page.getByRole("heading", { name: "Aman" })).toBeVisible();

    // Vault note delete lives inside Note sheet & EditEntrySheet with 5s Undo toast
    await page.getByTestId("nav-tab-vault").click();
    await expect(page.getByRole("button", { name: "Delete note" })).toHaveCount(0);
    await page.getByRole("button", { name: /Open note: safe pin 9911 #home/i }).click();
    await expect(page.getByTestId("vault-note-sheet")).toBeVisible();
    await page.getByRole("button", { name: "Edit Note" }).click();
    await page.getByTestId("edit-delete-entry-btn").click();
    await expect(page.getByText("safe pin 9911 #home")).toHaveCount(0);
    await page.getByTestId("toast-undo-btn").click();
    await expect(page.getByText("safe pin 9911 #home")).toBeVisible();
  });

  test("Parser extracts explicit $20 USD under INR default and Groups keep creation currency (FINAL-03)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Default currency is INR; "Paid $20 lunch" must save & render as $20
    const captureInput = page.getByLabel("Capture note or transaction");
    await captureInput.fill("Paid $20 lunch");
    await expect(page.getByText(/\$20\b/).first()).toBeVisible();
    await page.getByTestId("save-drop-btn").click();

    await page.getByTestId("nav-tab-money").click();
    await expect(page.getByText(/\$20\b/).first()).toBeVisible();
    await expect(page.getByText("₹20")).toHaveCount(0);

    // Create INR Group, add 500 expense, then switch global default to USD
    await page.getByRole("button", { name: /^Groups$/i }).click();
    await page.getByRole("button", { name: /New Group/i }).click();
    await page.getByLabel("Group name").fill("Goa");
    await page.getByLabel("Group members").fill("You, Aman");
    await page.getByRole("button", { name: "Create Group Ledger" }).click();

    await page.getByRole("button", { name: /Add Expense/i }).click();
    await page.getByLabel("Expense title").fill("Ferry");
    await page.getByLabel("Expense amount").fill("500");
    await page.getByRole("button", { name: /Save Group Expense/i }).click();
    await expect(page.getByText("₹500").first()).toBeVisible();

    // Switch global default currency to USD via Settings sheet
    await page.getByTestId("open-settings-btn").click();
    await expect(page.getByTestId("settings-sheet")).toBeVisible();
    await page.getByLabel("Preferred Currency").selectOption("USD");
    await page.getByRole("button", { name: "Close settings" }).click();

    // Existing Goa group retains INR currency and ₹500 display
    await expect(page.getByText(/· INR ·/)).toBeVisible();
    await expect(page.getByText("₹500").first()).toBeVisible();
  });

  test("NOTE drafts support 4-tab reclassification and saved Vault notes can be edited (FINAL-04)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // 1. Plain note draft shows Edit pencil and 4-way switcher in EditEntrySheet
    const input = page.getByLabel("Capture note or transaction");
    await input.fill("Coffee catchup");
    await page.getByRole("button", { name: "Edit draft Coffee catchup" }).click();

    const sheet = page.getByTestId("edit-entry-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Note" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Spend" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Split/IOU" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Alert" })).toBeVisible();

    // Reclassify plain NOTE draft -> SPEND using shared NumericKeypad
    await sheet.getByRole("button", { name: "Spend" }).click();
    await page.getByLabel(/Amount/i).fill("180");
    await sheet.getByRole("button", { name: /^Save$/i }).click();
    await expect(page.getByTestId("live-preview-card")).toContainText("UPI");
    await expect(page.getByText("₹180").first()).toBeVisible();

    // 2. Save a Vault note, open Note Detail Sheet, and edit its content & tags
    await input.fill("Locker code 1122 #office");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("save-celebration")).toBeVisible();

    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /Open note: Locker code 1122 #office/i }).click();
    await expect(page.getByTestId("vault-note-sheet")).toBeVisible();
    await page.getByRole("button", { name: "Edit Note" }).click();
    await expect(page.getByTestId("edit-entry-sheet")).toBeVisible();
    await page.getByLabel("Note Content").fill("Locker code 3344 updated");
    await page.getByLabel("Tags").fill("office, finance");
    await page.getByRole("button", { name: /^Save$/i }).click();

    await expect(page.getByText("Locker code 3344 updated")).toBeVisible();
    await expect(page.getByRole("article").getByText("#finance")).toBeVisible();

    await page.reload();
    await page.getByTestId("nav-tab-vault").click();
    await expect(page.getByText("Locker code 3344 updated")).toBeVisible();
  });

  test("Group expenses can be edited/deleted with recomputed debt and groups require delete confirmation (FINAL-05)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByTestId("nav-tab-money").click();
    await page.getByRole("button", { name: /^Groups$/i }).click();

    await page.getByRole("button", { name: /New Group/i }).click();
    await page.getByLabel("Group name").fill("Coorg");
    await page.getByLabel("Group members").fill("You, Aman");
    await page.getByRole("button", { name: "Create Group Ledger" }).click();

    await page.getByRole("button", { name: /Add Expense/i }).click();
    await page.getByLabel("Expense title").fill("Villa");
    await page.getByLabel("Expense amount").fill("1000");
    await page.getByRole("button", { name: /Save Group Expense/i }).click();
    await expect(page.getByText("₹500").first()).toBeVisible();

    // Edit expense amount and verify debt transfer updates
    await page.getByRole("button", { name: "Edit Villa" }).click();
    const groupSheet = page.getByTestId("edit-group-expense-sheet");
    await expect(groupSheet).toBeVisible();
    await groupSheet.getByLabel(/Amount/i).fill("2000");
    await groupSheet.getByRole("button", { name: /^Save$/i }).click();
    await expect(page.getByText("₹2,000").first()).toBeVisible();
    await expect(page.getByText("₹1,000").first()).toBeVisible();

    // Delete expense from modal & test 5s Undo
    await page.getByRole("button", { name: "Edit Villa" }).click();
    await page.getByTestId("edit-delete-group-expense-btn").click();
    await expect(page.getByText("Everyone in Coorg is balanced.")).toBeVisible();
    await page.getByTestId("toast-undo-btn").click();
    await expect(page.getByText("₹1,000").first()).toBeVisible();

    // Delete Group via unambiguous Delete group icon requires two-step confirmation prompt
    await page.getByRole("button", { name: "Delete group Coorg" }).click();
    await expect(page.getByText(/Delete “Coorg”/i)).toBeVisible();
    await page.getByRole("button", { name: "Confirm Delete Group" }).click();
    await expect(page.getByText("No group ledgers yet")).toBeVisible();

    await page.reload();
    await page.getByTestId("nav-tab-money").click();
    await page.getByRole("button", { name: /^Groups$/i }).click();
    await expect(page.getByText("No group ledgers yet")).toBeVisible();
  });

  test("Demotes unconfigured AI Split, renders no-speech pill, and shows one-time permission rationales (FINAL-06)", async ({
    page,
  }) => {
    // Case A: Speech unavailable + unconfigured AI key
    await page.addInitScript(() => {
      try {
        delete (window as unknown as Record<string, unknown>).SpeechRecognition;
        delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
      } catch {
        // Ignore non-configurable properties
      }
      Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
      Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
    });
    await openAppRoot(page);

    await expect(page.getByRole("button", { name: /AI Split/i })).toHaveCount(0);
    const addAiBtn = page.getByRole("button", { name: "Advanced: Add AI key" });
    await expect(addAiBtn).toBeVisible();
    await addAiBtn.click();
    const advAiSheet = page.getByTestId("advanced-settings-sheet");
    await expect(advAiSheet).toBeVisible();
    await expect(advAiSheet.getByLabel("Gemini API key", { exact: true })).toBeFocused();
    await advAiSheet.getByRole("button", { name: "Done", exact: true }).click();
    await expect(advAiSheet).toHaveCount(0);
    await expect(page.getByTestId("capture-screen")).toBeVisible();
    await expect(page.getByTestId("voice-unavailable-pill")).toHaveText(
      /Voice unavailable in this browser/
    );
    await expect(page.getByRole("button", { name: /^Speak$/i })).toHaveCount(0);

    // Notification rationale shows once before first future reminder scheduling
    await page.getByLabel("Capture note or transaction").fill("Netflix 7 day trial ends Sunday 6pm");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("notif-rationale-banner")).toContainText(
      "Allow alerts so NisVoice can warn you before trials and bills are due."
    );
    await page.getByTestId("confirm-notif-rationale-btn").click();
    await expect(page.getByTestId("notif-rationale-banner")).toHaveCount(0);

    await page.getByLabel("Capture note or transaction").fill("Prime 5 day trial ends Friday");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("notif-rationale-banner")).toHaveCount(0);

    // Case B: Mock Web Speech API to verify one-time mic permission rationale
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__speechStartedCount = 0;
      class FakeSpeechRecognition {
        lang = "en-IN";
        interimResults = true;
        continuous = true;
        maxAlternatives = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onresult: ((e: unknown) => void) | null = null;
        start() {
          const cur = Number((window as unknown as Record<string, unknown>).__speechStartedCount ?? 0);
          (window as unknown as Record<string, unknown>).__speechStartedCount = cur + 1;
          this.onstart?.();
        }
        stop() {
          this.onend?.();
        }
      }
      Object.defineProperty(window, "SpeechRecognition", {
        value: FakeSpeechRecognition,
        configurable: true,
      });
    });
    await openAppRoot(page);

    await page.getByRole("button", { name: /^Speak$/i }).click();
    await expect(page.getByTestId("mic-rationale-banner")).toContainText(
      "audio is never recorded or stored"
    );
    const beforeConfirmStarts = await page.evaluate(
      () => (window as unknown as Record<string, unknown>).__speechStartedCount
    );
    expect(beforeConfirmStarts).toBe(0);

    await page.getByTestId("confirm-mic-rationale-btn").click();
    await expect(page.getByTestId("mic-rationale-banner")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Stop$/i })).toBeVisible();
    await page.getByRole("button", { name: /^Stop$/i }).click();

    // Second mic tap skips rationale immediately
    await page.getByRole("button", { name: /^Speak$/i }).click();
    await expect(page.getByTestId("mic-rationale-banner")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Stop$/i })).toBeVisible();
  });

  test("Hero foregrounds voice CTA and Clear Demo Data removes only demo items (FINAL-07)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Voice-first hero CTA sits above tertiary Try a Demo Instead link; Set PIN is absent in header
    await expect(
      page.getByRole("button", { name: /Tap & Speak Your First Capture/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Try a Demo Instead/i })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Set PIN/i })).toHaveCount(0);

    // Seed Demo data from first-run Tertiary link and mix with real captures
    await page.getByRole("button", { name: /Try a Demo Instead/i }).click();
    await expect(page.getByTestId("demo-mode-banner")).toBeVisible();

    const input = page.getByLabel("Capture note or transaction");
    await input.fill("Paid 150 tea");
    await page.getByTestId("save-drop-btn").click();
    await expect(input).toHaveValue("");
    await input.fill("Paid 250 bagel");
    await page.getByTestId("save-drop-btn").click();
    await expect(input).toHaveValue("");

    await page.getByTestId("nav-tab-money").click();
    await expect(page.getByText("Petrol (HP Pump)")).toBeVisible();
    await expect(page.getByText("Tea")).toBeVisible();
    await expect(page.getByText("Bagel")).toBeVisible();

    // Clear Demo Data leaves real entries intact across reload
    await page.getByTestId("clear-demo-data-btn").click();
    await expect(page.getByTestId("demo-mode-banner")).toHaveCount(0);
    await expect(page.getByText("Petrol (HP Pump)")).toHaveCount(0);
    await expect(page.getByText("Tea")).toBeVisible();
    await expect(page.getByText("Bagel")).toBeVisible();

    await page.reload();
    await page.getByTestId("nav-tab-money").click();
    await expect(page.getByText("Petrol (HP Pump)")).toHaveCount(0);
    await expect(page.getByText("Tea")).toBeVisible();
    await expect(page.getByText("Bagel")).toBeVisible();

    // Capture #3 collapses Quick Examples behind Tertiary toggle
    await page.getByTestId("nav-tab-capture").click();
    await input.fill("Gate code 4488 #home");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("save-celebration")).toContainText("Capture #3 saved");
    await expect(page.getByRole("button", { name: /^Examples$/i })).toBeVisible();
  });

  test("Demo Mode disappears after first real capture and can only be re-triggered from Settings -> Advanced (ADV-06)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await expect(
      page.getByRole("button", { name: /Try a Demo Instead/i })
    ).toBeVisible();

    // Save one real capture -> onboardingSeen becomes true; even after Undo, hero no longer offers Demo Mode
    const input = page.getByLabel("Capture note or transaction");
    await input.fill("Paid 95 coffee");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();
    await page.getByTestId("toast-undo-btn").click();
    await expect(
      page.getByRole("button", { name: /Tap & Speak Your First Capture/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Try a Demo Instead/i })
    ).toHaveCount(0);

    // Reload keeps Demo Mode hidden from Capture
    await page.reload();
    await expect(
      page.getByRole("button", { name: /Try a Demo Instead/i })
    ).toHaveCount(0);

    // Trigger Sample Data from Settings -> Advanced -> Sample Data
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    await expect(advSheet).toBeVisible();
    await advSheet.getByTestId("advanced-load-sample-data-btn").click();

    await expect(advSheet).toHaveCount(0);
    await expect(page.getByTestId("demo-mode-banner")).toBeVisible();
    await page.getByTestId("clear-demo-data-btn").click();
    await expect(page.getByTestId("demo-mode-banner")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Try a Demo Instead/i })
    ).toHaveCount(0);
  });

  test("Plain-language terminology, neutral Money icon, and truthful calendar toast work across themes (FINAL-09)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await expect(page.getByText("Private & Offline First")).toBeVisible();
    await expect(page.getByText(/Zero-Server/i)).toHaveCount(0);

    // BottomNav shows final 4 tab labels (no Radar) and spring tonal active pill
    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(nav.getByText("Capture", { exact: true })).toBeVisible();
    await expect(nav.getByText("Schedule", { exact: true })).toBeVisible();
    await expect(nav.getByText("Money", { exact: true })).toBeVisible();
    await expect(nav.getByText("Vault", { exact: true })).toBeVisible();
    await expect(nav.getByText(/Radar/i)).toHaveCount(0);
    await expect(nav.getByTestId("bottom-nav-active-pill")).toBeVisible();
    await expect(nav.getByTestId("nav-tab-capture")).toHaveAttribute(
      "aria-current",
      "page"
    );

    // Schedule + New opens shared QuickAmountSheet defaulted to Alert without clobbering Capture composer
    await page.getByLabel("Capture note or transaction").fill("Draft stays intact");
    await page.getByTestId("nav-tab-today").click();
    await expect(page.getByTestId("schedule-screen")).toBeVisible();
    await page.getByTestId("schedule-new-btn").click();
    const quickAlertSheet = page.getByTestId("quick-amount-sheet");
    await expect(quickAlertSheet).toBeVisible();
    await expect(
      quickAlertSheet.getByRole("button", { name: "Alert", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await quickAlertSheet.getByLabel("Alert Title").fill("Cancel Prime Trial");
    await quickAlertSheet.getByTestId("quick-amount-save-btn").click();
    await expect(page.getByTestId("schedule-total-pending")).toHaveText("1");

    await page.getByRole("button", { name: "Calendar", exact: true }).click();
    await page.getByRole("button", { name: /Add Recurring/i }).click();
    await page.getByLabel("Recurring alert title").fill("Netflix");
    await page.getByRole("button", { name: "Save Monthly Alert" }).click();
    await expect(
      page.getByText("Netflix — alerts set for 48h & 12h before")
    ).toBeVisible();

    // Edit recurring event's title & day cleanly
    await page.getByRole("button", { name: "Edit recurring Netflix" }).click();
    await page.getByLabel("Recurring alert title").fill("Netflix Pro");
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(
      page.getByText("Netflix Pro updated — alerts set for 48h & 12h before")
    ).toBeVisible();

    // RECUR-03: Recurring event due Today appears in Timeline Today bucket, donut total, BottomNav badge, and Capture KPI
    await page.getByRole("button", { name: "Timeline", exact: true }).click();
    const scheduleScreen = page.getByTestId("schedule-screen");
    await expect(page.getByTestId("schedule-total-pending")).toHaveText("2");
    await expect(page.getByTestId("schedule-count-today")).toHaveText("1");
    await expect(scheduleScreen.getByText("Netflix Pro", { exact: true })).toBeVisible();
    await expect(scheduleScreen.getByText(/Recurring · Trial Alert/)).toBeVisible();
    await expect(page.getByTestId("nav-badge-today")).toHaveText("1");

    // Unsaved Capture composer text was NOT overwritten by + New, and Capture KPI includes Recurring Event
    await page.getByTestId("nav-tab-capture").click();
    await expect(page.getByLabel("Capture note or transaction")).toHaveValue("Draft stays intact");
    await page.getByLabel("Capture note or transaction").fill("");
    await expect(page.getByTestId("capture-kpi-schedule")).toHaveText("2");
    await page.getByLabel("Capture note or transaction").fill("Draft stays intact");

    // Vault Lock & Backups simplified: keeps security/cloud/encrypted backup, excludes moved items
    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /^Lock & Backups$/i }).click();
    const posture = page.getByRole("region", { name: "Vault security status" });
    await expect(posture.getByText("Screen Blur", { exact: true })).toBeVisible();
    await expect(posture.getByText("App Lock", { exact: true })).toBeVisible();
    await expect(posture.getByText("Backup", { exact: true })).toBeVisible();
    await expect(page.getByText("Hide Screen in App Switcher")).toBeVisible();
    await expect(page.getByText("Custom AI Key (Gemini)")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Encrypted Backup (.nisvault)" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Export Unencrypted JSON" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Import \.nisvault/i })).toHaveCount(0);

    await page.getByTestId("open-settings-btn").click();
    await page.getByRole("button", { name: /^Dark$/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByRole("button", { name: "Encrypted Backup (.nisvault)" })).toBeVisible();
  });

  test("PWA Voice Capture shortcut in manifest deep-links /?listen=1 to focus composer and start listening (FINAL-10)", async ({
    page,
  }) => {
    const manifestRes = await page.request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      background_color?: string;
      theme_color?: string;
      shortcuts?: Array<{
        name: string;
        short_name?: string;
        description?: string;
        url: string;
      }>;
    };
    expect(manifest.background_color).toBe("#F2F4F8");
    expect(manifest.theme_color).toBe("#1648F5");
    const voiceShortcut = manifest.shortcuts?.find((s) => s.url === "/?listen=1");
    expect(voiceShortcut?.name).toBe("Voice Capture");
    expect(voiceShortcut?.short_name).toBe("Voice Capture");
    expect(JSON.stringify(manifest)).not.toMatch(/\bdrops?\b/i);

    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__shortcutListenCount = 0;
      class FakeSpeechRecognition {
        lang = "en-IN";
        interimResults = true;
        continuous = true;
        maxAlternatives = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onresult: ((e: unknown) => void) | null = null;
        start() {
          const cur = Number((window as unknown as Record<string, unknown>).__shortcutListenCount ?? 0);
          (window as unknown as Record<string, unknown>).__shortcutListenCount = cur + 1;
          this.onstart?.();
        }
        stop() {
          this.onend?.();
        }
      }
      Object.defineProperty(window, "SpeechRecognition", {
        value: FakeSpeechRecognition,
        configurable: true,
      });
    });

    await page.goto("/?listen=1");
    await expect(page.getByText("Listening... speak naturally")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Stop$/i })).toBeVisible();
    await expect(page.getByLabel("Capture note or transaction")).toBeFocused();
    const count = await page.evaluate(
      () => (window as unknown as Record<string, unknown>).__shortcutListenCount
    );
    expect(count).toBe(1);
  });

  test("Settings sheet keeps everyday prefs while Advanced hosts AI key, language, backups, and haptics (FINAL-08 / ADV-01..03)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Open Settings directly from Capture header
    await page.getByTestId("open-settings-btn").click();
    const sheet = page.getByTestId("settings-sheet");
    await expect(sheet).toBeVisible();

    // Main Settings sheet no longer holds moved controls
    await expect(sheet.getByLabel("Voice Recognition Language")).toHaveCount(0);
    await expect(sheet.getByRole("switch", { name: "Toggle Haptic Feedback" })).toHaveCount(0);

    // Update everyday prefs in main Settings
    await sheet.getByRole("button", { name: /^Dark$/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await sheet.getByLabel("Preferred Currency").selectOption("EUR");
    await sheet.getByRole("switch", { name: "Toggle Pre-Alarms" }).click();
    await expect(
      sheet.getByRole("switch", { name: "Toggle Pre-Alarms" })
    ).toHaveAttribute("aria-checked", "false");

    // Navigate into Advanced Settings sheet
    await sheet.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    await expect(advSheet).toBeVisible();
    await expect(
      advSheet.getByText(
        "NisVoice works fully offline without this. Adding your own key only improves recognition of unusual phrasing — most people never need it."
      )
    ).toBeVisible();

    // Test AI key save & clear
    const keyInput = advSheet.getByLabel("Gemini API key", { exact: true });
    await keyInput.fill("AIzaTestLocalKey123");
    await advSheet.getByRole("button", { name: "Save", exact: true }).click();
    const clearKeyBtn = advSheet.getByRole("button", { name: "Clear Gemini API key" });
    await expect(clearKeyBtn).toBeVisible();
    await clearKeyBtn.click();
    await expect(clearKeyBtn).toHaveCount(0);
    await expect(keyInput).toHaveValue("");

    // Test Voice Language switch & Haptics toggle
    await advSheet.getByLabel("Voice Recognition Language").selectOption("en-GB");
    await advSheet.getByRole("switch", { name: "Toggle Haptic Feedback" }).click();
    await expect(
      advSheet.getByRole("switch", { name: "Toggle Haptic Feedback" })
    ).toHaveAttribute("aria-checked", "false");

    // Test Unencrypted JSON export warning stays intact and Encrypted Backup stays out
    await expect(
      advSheet.getByRole("button", { name: /Encrypted Backup/i })
    ).toHaveCount(0);
    await advSheet.getByRole("button", { name: "Export Unencrypted JSON" }).click();
    await expect(
      advSheet.getByRole("region", { name: "Plaintext export security warning" })
    ).toBeVisible();
    await advSheet.getByRole("button", { name: "Cancel", exact: true }).click();

    await page.keyboard.press("Escape");
    await expect(advSheet).toHaveCount(0);
    await expect(sheet).toHaveCount(0);

    // Reload and verify persisted settings via Settings button on Vault tab
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /^Lock & Backups$/i }).click();

    // Moved controls are absent from Vault -> Lock & Backups
    await expect(page.getByText("Appearance & Alerts")).toHaveCount(0);
    await expect(page.getByText("Custom AI Key (Gemini)")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Export Unencrypted JSON" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Import \.nisvault/i })).toHaveCount(0);

    // Lock & Backups controls genuinely stayed in Vault
    await expect(page.getByText("Hide Screen in App Switcher")).toBeVisible();
    await expect(
      page.getByRole("switch", { name: "Toggle Auto-Clear Copied Secrets" })
    ).toBeVisible();
    await expect(page.getByLabel("Set 4 to 8 digit Vault PIN")).toBeVisible();
    await expect(page.getByText("Google Cloud Sync")).toBeVisible();
    await expect(page.getByRole("button", { name: "Encrypted Backup (.nisvault)" })).toBeVisible();

    await page.getByTestId("open-settings-btn").click();
    await expect(page.getByLabel("Preferred Currency")).toHaveValue("EUR");
    await expect(
      page.getByRole("switch", { name: "Toggle Pre-Alarms" })
    ).toHaveAttribute("aria-checked", "false");
    await page.getByTestId("settings-advanced-row").click();
    await expect(page.getByLabel("Voice Recognition Language")).toHaveValue("en-GB");
    await expect(
      page.getByRole("switch", { name: "Toggle Haptic Feedback" })
    ).toHaveAttribute("aria-checked", "false");
  });

  test("Quick Amount mode enters plain numerals via NumericKeypad and saves into Capture/Money flow (DESIGN-09)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByLabel("Capture note or transaction").fill("Unsaved draft stays untouched");
    await page.getByTestId("open-quick-amount-btn").click();

    const quickSheet = page.getByTestId("quick-amount-sheet");
    await expect(quickSheet).toBeVisible();
    await expect(quickSheet.getByTestId("quick-amount-keypad")).toBeVisible();

    for (const digit of ["3", "4", "5"]) {
      await quickSheet.getByRole("button", { name: digit, exact: true }).click();
    }
    await quickSheet.getByLabel("Optional spend note").fill("Cold Brew");
    await quickSheet.getByTestId("quick-amount-save-btn").click();

    await expect(quickSheet).toHaveCount(0);
    await expect(page.getByLabel("Capture note or transaction")).toHaveValue(
      "Unsaved draft stays untouched"
    );
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();

    await page.getByTestId("nav-tab-money").click();
    await expect(page.getByTestId("money-month-total")).toContainText("345");
    await expect(page.getByText("Cold Brew")).toBeVisible();

    // Money + New (Spending) opens shared QuickAmountSheet defaulted to Spend
    await page.getByTestId("money-new-btn").click();
    await expect(quickSheet).toBeVisible();
    await expect(
      quickSheet.getByRole("button", { name: "Spend", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await quickSheet.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(quickSheet).toHaveCount(0);

    // Money + New (Friends) opens shared QuickAmountSheet defaulted to Split
    await page.getByRole("button", { name: /^Friends$/i }).click();
    await page.getByTestId("money-new-btn").click();
    await expect(quickSheet).toBeVisible();
    await expect(
      quickSheet.getByRole("button", { name: "Split", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    for (const digit of ["1", "2", "0"]) {
      await quickSheet.getByRole("button", { name: digit, exact: true }).click();
    }
    await quickSheet.getByLabel("Friend name").fill("Riya");
    await quickSheet.getByTestId("quick-amount-save-btn").click();
    await expect(quickSheet).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Riya" })).toBeVisible();
  });

  test("Passed RecurringEvent occurrence automatically rolls over to next valid future occurrence on app open (RECUR-05)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByTestId("nav-tab-today").click();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
    await page.getByRole("button", { name: /Add Recurring/i }).click();
    await page.getByLabel("Recurring alert title").fill("Spotify Rollover");
    await page.getByLabel("Day of month").fill("15");
    await page.getByRole("button", { name: "Save Monthly Alert" }).click();
    await expect(
      page.getByText("Spotify Rollover — alerts set for 48h & 12h before")
    ).toBeVisible();
    await page.getByTestId("confirm-notif-rationale-btn").click();

    // Simulate the stored occurrence having passed in the past
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = window.indexedDB.open("nisvoice-local-db", 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const snap = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const tx = db.transaction("workspace", "readonly");
        const req = tx.objectStore("workspace").get("primary");
        req.onsuccess = () => resolve(req.result as Record<string, unknown>);
        req.onerror = () => reject(req.error);
      });
      const recList = snap.recurringEvents as Array<Record<string, unknown>>;
      recList[0].scheduledForOccurrenceAt = "2020-01-15T23:30:00.000Z";
      recList[0].notificationIds = [9991, 9992];
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("workspace", "readwrite");
        tx.objectStore("workspace").put(snap, "primary");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });

    // Reload app -> normal app-open hydration automatically reconciles rollover
    await page.reload();
    await page.getByTestId("nav-tab-today").click();
    await expect(
      page.getByTestId("schedule-screen").getByText("Spotify Rollover", { exact: true })
    ).toBeVisible();

    const rolledState = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = window.indexedDB.open("nisvoice-local-db", 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const snap = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const tx = db.transaction("workspace", "readonly");
        const req = tx.objectStore("workspace").get("primary");
        req.onsuccess = () => resolve(req.result as Record<string, unknown>);
        req.onerror = () => reject(req.error);
      });
      db.close();
      const recList = snap.recurringEvents as Array<{
        scheduledForOccurrenceAt?: string;
        notificationIds?: number[];
      }>;
      return recList[0];
    });

    expect(Date.parse(rolledState.scheduledForOccurrenceAt ?? "")).toBeGreaterThan(
      Date.now()
    );
    expect(rolledState.notificationIds).toEqual([]);
  });

  test("Classifies 'paid 2000 to harpal' as Expense with inline Save and Enter-to-save (DEVICE-UX)", async ({
    page,
  }) => {
    await openAppRoot(page);
    const composer = page.getByLabel("Capture note or transaction");

    await composer.fill("paid 2000 to harpal");
    await expect(page.getByTestId("composer-inline-status")).toContainText("Expense · Harpal");
    await expect(page.getByTestId("composer-inline-status")).toContainText("₹2,000");

    // Inline composer Save pill saves without scrolling to preview bottom
    await page.getByTestId("composer-save-btn").click();
    await expect(page.getByTestId("save-celebration")).toContainText("Saved privately on device");

    // Enter key submits cleanly from composer too
    await composer.fill("sent 1999 to ravi via gpay");
    await composer.press("Enter");
    await expect(page.getByText("Capture #2 saved")).toBeVisible();

    await page.getByTestId("nav-tab-money").click();
    await expect(page.getByText("Harpal")).toBeVisible();
    await expect(page.getByText("Ravi")).toBeVisible();
    await expect(page.getByText("₹2,000").first()).toBeVisible();

    // Focusing Optional spend note inside Quick Amount must never trigger backdrop dismissal
    await page.getByTestId("nav-tab-capture").click();
    await page.getByTestId("open-quick-amount-btn").click();
    const sheet = page.getByTestId("quick-amount-sheet");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "5", exact: true }).click();
    await sheet.getByRole("button", { name: "0", exact: true }).click();
    const noteInput = sheet.getByLabel("Optional spend note");
    await noteInput.focus();
    await expect(sheet).toBeVisible();
    await noteInput.fill("Metro");
    await page.getByTestId("quick-amount-save-btn").click();
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Metro")).toBeVisible();
  });

  test("Money Groups +New prompts group creation when empty and uses open USD group currency under INR global default (CLOSE-01)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Create a USD group by temporarily setting currency to USD
    await page.getByTestId("open-settings-btn").click();
    await page.getByLabel("Preferred Currency").selectOption("USD");
    await page.getByRole("button", { name: "Close settings" }).click();

    await page.getByTestId("nav-tab-money").click();
    await page.getByRole("button", { name: /^Groups$/i }).click();

    // When no group exists yet, header +New prompts Create Group Ledger (not QuickAmount personal spend)
    await page.getByTestId("money-new-btn").click();
    await expect(page.getByTestId("quick-amount-sheet")).toHaveCount(0);
    await expect(page.getByLabel("Group name")).toBeVisible();

    await page.getByLabel("Group name").fill("NYC Trip");
    await page.getByLabel("Group members").fill("You, Sam");
    await page.getByRole("button", { name: "Create Group Ledger" }).click();
    await expect(page.getByText(/· USD ·/)).toBeVisible();

    // Switch global default currency back to INR while NYC Trip stays open in USD
    await page.getByTestId("open-settings-btn").click();
    await page.getByLabel("Preferred Currency").selectOption("INR");
    await page.getByRole("button", { name: "Close settings" }).click();
    await expect(page.getByText(/· USD ·/)).toBeVisible();

    // Tap header +New while NYC Trip (USD) is open: opens Group Expense form in USD, never personal Spend
    await page.getByTestId("money-new-btn").click();
    await expect(page.getByTestId("quick-amount-sheet")).toHaveCount(0);
    await expect(page.getByPlaceholder("$ Amt")).toBeVisible();

    await page.getByLabel("Expense title").fill("Subway Pass");
    await page.getByLabel("Expense amount").fill("34");
    await page.getByRole("button", { name: /Save Group Expense/i }).click();

    await expect(page.getByText("Subway Pass")).toBeVisible();
    await expect(page.getByText(/\$34\b/).first()).toBeVisible();

    // Confirm zero personal INR spend was created
    await page.getByRole("button", { name: /^Spending$/i }).click();
    await expect(page.getByText("No expenses logged yet")).toBeVisible();
    await expect(page.getByTestId("money-month-total")).toContainText("₹0");
  });

  test("Restoring a backup with future reminders and recurring alerts strips notificationIds and triggers scheduling on new device (CLOSE-02)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Add future reminder and future monthly alert
    await page.getByLabel("Capture note or transaction").fill("Prime 7 day trial ends Sunday");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("notif-rationale-banner")).toBeVisible();
    await page.getByTestId("confirm-notif-rationale-btn").click();
    await expect(page.getByTestId("notif-rationale-banner")).toHaveCount(0);

    await page.getByTestId("nav-tab-today").click();
    await page.getByRole("button", { name: /^Calendar$/i }).click();
    await page.getByRole("button", { name: /Add Recurring/i }).click();
    await page.getByLabel("Recurring alert title").fill("Cloud Backup Test");
    await page.getByRole("button", { name: "Save Monthly Alert" }).click();
    await expect(page.getByText(/Cloud Backup Test — alerts set for/i)).toBeVisible();

    // Export JSON backup and verify transport stripping of notificationIds
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    const dlPromise = page.waitForEvent("download");
    await advSheet.getByRole("button", { name: /Export Unencrypted JSON/i }).click();
    await advSheet.getByRole("button", { name: /Export Unencrypted JSON Anyway/i }).click();
    const dl = await dlPromise;
    const chunks: Buffer[] = [];
    for await (const c of await dl.createReadStream()) {
      chunks.push(Buffer.from(c));
    }
    const exportedText = Buffer.concat(chunks).toString("utf8");
    expect(exportedText).toContain("Cloud Backup Test");
    expect(exportedText).not.toContain('"notificationIds"');
    await advSheet.getByRole("button", { name: "Done", exact: true }).click();

    // Wipe to simulate clean/new device, then import backup
    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /^Lock & Backups$/i }).click();
    await page.getByRole("button", { name: /Erase All Data/i }).click();
    await page.getByRole("button", { name: /Confirm Wipe/i }).click();

    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    await advSheet.getByLabel("Import .nisvault or .json backup file").setInputFiles({
      name: dl.suggestedFilename(),
      mimeType: "application/json",
      buffer: Buffer.from(exportedText, "utf8"),
    });
    await advSheet.getByRole("button", { name: "Done", exact: true }).click();

    // Restored reminders + recurring events must prompt scheduling rather than staying silently unscheduled
    await expect(page.getByTestId("notif-rationale-banner")).toBeVisible();
    await page.getByTestId("confirm-notif-rationale-btn").click();
    await expect(page.getByText("Alert reminders enabled")).toBeVisible();
  });

  test("Settings Pre-Alarms copy reflects 48h/12h and 24h/2h offsets and turning it off clears scheduled IDs (CLOSE-03)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Create reminder and recurring event
    await page.getByLabel("Capture note or transaction").fill("Cancel Spotify 5 day trial ends Friday");
    await page.getByTestId("save-drop-btn").click();
    await page.getByTestId("confirm-notif-rationale-btn").click();

    await page.getByTestId("nav-tab-today").click();
    await page.getByRole("button", { name: /^Calendar$/i }).click();
    await page.getByRole("button", { name: /Add Recurring/i }).click();
    await page.getByLabel("Recurring alert title").fill("Home Wi-Fi");
    await page.getByRole("button", { name: "Save Monthly Alert" }).click();

    // Seed synthetic native notification IDs into IndexedDB so we can prove toggle-off clears them
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open("nisvoice-local-db", 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const snap = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const tx = db.transaction("workspace", "readonly");
        const req = tx.objectStore("workspace").get("primary");
        req.onsuccess = () => resolve(req.result as Record<string, unknown>);
        req.onerror = () => reject(req.error);
      });
      const rems = (snap.reminders as Array<{ notificationIds: number[] }>).map((r) => ({
        ...r,
        notificationIds: [1101, 1102],
      }));
      const recs = (snap.recurringEvents as Array<{ notificationIds?: number[] }>).map((ev) => ({
        ...ev,
        notificationIds: [2201, 2202],
      }));
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("workspace", "readwrite");
        tx.objectStore("workspace").put({ ...snap, reminders: rems, recurringEvents: recs }, "primary");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });
    await page.reload();

    await page.getByTestId("open-settings-btn").click();
    const sheet = page.getByTestId("settings-sheet");
    await expect(
      sheet.getByText("48h/12h before trials & subscriptions, 24h/2h before bills & warranties")
    ).toBeVisible();

    await sheet.getByRole("switch", { name: "Toggle Pre-Alarms" }).click();
    await expect(sheet.getByRole("switch", { name: "Toggle Pre-Alarms" })).toHaveAttribute(
      "aria-checked",
      "false"
    );

    // Wait briefly for IDB queue flush & assert all stored notificationIds were cleared
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open("nisvoice-local-db", 1);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          const snap = await new Promise<Record<string, unknown>>((resolve, reject) => {
            const tx = db.transaction("workspace", "readonly");
            const req = tx.objectStore("workspace").get("primary");
            req.onsuccess = () => resolve(req.result as Record<string, unknown>);
            req.onerror = () => reject(req.error);
          });
          db.close();
          const remIds = (snap.reminders as Array<{ notificationIds: number[] }>).flatMap(
            (r) => r.notificationIds
          );
          const recIds = (
            snap.recurringEvents as Array<{ notificationIds?: number[] }>
          ).flatMap((ev) => ev.notificationIds ?? []);
          return remIds.length + recIds.length;
        })
      )
      .toBe(0);

    // Toggle back on cleanly
    await sheet.getByRole("switch", { name: "Toggle Pre-Alarms" }).click();
    await expect(sheet.getByRole("switch", { name: "Toggle Pre-Alarms" })).toHaveAttribute(
      "aria-checked",
      "true"
    );
  });

  test("Yearly recurring events appear only in their target month with Yearly labeling while Monthly appears in every month (CLOSE-04)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByTestId("nav-tab-today").click();
    await page.getByRole("button", { name: /^Calendar$/i }).click();

    // Move to next month so target month differs from current month
    await page.getByRole("button", { name: "Next month" }).click();
    await page.getByRole("button", { name: /Add Recurring/i }).click();

    const sheet = page.getByTestId("calendar-recurring-sheet");
    await sheet.getByRole("button", { name: "Yearly", exact: true }).click();
    await expect(sheet.getByRole("heading", { name: "Yearly Alert" })).toBeVisible();
    await sheet.getByLabel("Recurring alert title").fill("Domain Renewal");
    await sheet.getByLabel("Alert type").selectOption("Subscription");
    await sheet.getByLabel("Day of month").fill("14");
    await sheet.getByRole("button", { name: "Save Yearly Alert" }).click();
    await expect(sheet).toHaveCount(0);

    // Next month shows Domain Renewal with "Yearly" label on day 14
    const calView = page.getByTestId("schedule-calendar-view");
    await expect(calView).toContainText("1 scheduled");
    await calView.getByRole("button", { name: "14", exact: true }).click();
    await expect(calView.getByText("Domain Renewal")).toBeVisible();
    await expect(calView.getByText(/Yearly · Subscription/)).toBeVisible();

    // Switching back to current month hides the yearly event cleanly (0 scheduled)
    await calView.getByRole("button", { name: "Previous month" }).click();
    await expect(calView).toContainText("0 scheduled");
    await calView.getByRole("button", { name: "14", exact: true }).click();
    await expect(calView.getByText("Domain Renewal")).toHaveCount(0);

    // Add a Monthly event and verify it displays in every month with "Monthly" labeling
    await calView.getByRole("button", { name: /Add Recurring/i }).click();
    await expect(sheet.getByRole("heading", { name: "Monthly Alert" })).toBeVisible();
    await sheet.getByLabel("Recurring alert title").fill("Home Rent");
    await sheet.getByLabel("Alert type").selectOption("EMI / Bill");
    await sheet.getByRole("button", { name: "Save Monthly Alert" }).click();
    await expect(calView.getByText(/Monthly · EMI \/ Bill/)).toBeVisible();

    await calView.getByRole("button", { name: "Next month" }).click();
    await expect(calView).toContainText("2 scheduled");
    await calView.getByRole("button", { name: "14", exact: true }).click();
    await expect(calView.getByText(/Monthly · EMI \/ Bill/)).toBeVisible();
    await expect(calView.getByText(/Yearly · Subscription/)).toBeVisible();
  });

  test("Schedule +New Alert exposes One-time, Monthly, and Yearly repeat creating ReminderEntry or RecurringEvent cleanly (CLOSE-06)", async ({
    page,
  }) => {
    await openAppRoot(page);
    await page.getByTestId("nav-tab-today").click();

    // 1. One-time alert via +New creates ReminderEntry
    await page.getByTestId("schedule-new-btn").click();
    const qaSheet = page.getByTestId("quick-amount-sheet");
    await expect(qaSheet).toBeVisible();
    await expect(
      qaSheet.getByRole("button", { name: "One-time", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await qaSheet.getByLabel("Alert Title").fill("One-time Doctor Visit");
    await qaSheet.getByTestId("quick-amount-save-btn").click();
    await expect(qaSheet).toHaveCount(0);
    await expect(page.getByText("One-time Doctor Visit")).toBeVisible();

    // 2. Monthly repeat via +New creates RecurringEvent
    await page.getByTestId("schedule-new-btn").click();
    await qaSheet.getByRole("button", { name: "Monthly", exact: true }).click();
    await qaSheet.getByLabel("Alert Title").fill("Apple Music");
    await qaSheet.getByLabel("Recurring alert kind").selectOption("Subscription");
    await qaSheet.getByTestId("quick-amount-save-btn").click();
    await expect(
      page.getByText("Apple Music — alerts set for 48h & 12h before")
    ).toBeVisible();
    await expect(page.getByTestId("schedule-screen").getByText("Apple Music")).toBeVisible();

    // 3. Yearly repeat via +New creates yearly RecurringEvent
    await page.getByTestId("schedule-new-btn").click();
    await qaSheet.getByRole("button", { name: "Yearly", exact: true }).click();
    await qaSheet.getByLabel("Alert Title").fill("Annual Domain Renewal");
    await qaSheet.getByTestId("quick-amount-save-btn").click();
    await expect(page.getByTestId("schedule-screen").getByText("Annual Domain Renewal")).toBeVisible();
  });

  test("Vault Lock & Backups and Settings Advanced Backups cross-reference each other clearly (CLOSE-08)", async ({
    page,
  }) => {
    await openAppRoot(page);

    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /^Lock & Backups$/i }).click();
    await expect(
      page.getByText(/Need to restore a backup or export unencrypted JSON\? Find those in Settings → Advanced → Backups\./)
    ).toBeVisible();

    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    await expect(
      advSheet.getByText(/To create an encrypted \.nisvault backup, go to Vault → Lock & Backups\./)
    ).toBeVisible();
  });

  test("Advanced Sample Data row clears active demo data instead of reloading it while preserving real entries (CLOSE-09)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Add one real capture first
    await page.getByLabel("Capture note or transaction").fill("Paid 75 tea");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();

    // Load demo data from Settings -> Advanced
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    const sampleRow = advSheet.getByTestId("advanced-load-sample-data-btn");
    await expect(sampleRow).toContainText("Load Sample Data");
    await sampleRow.click();
    await expect(page.getByTestId("demo-mode-banner")).toBeVisible();

    // Re-open Settings -> Advanced: row now clears demo data when tapped
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    await expect(sampleRow).toContainText("Clear Demo Data");
    await sampleRow.click();
    await expect(advSheet).toHaveCount(0);

    await expect(page.getByTestId("demo-mode-banner")).toHaveCount(0);
    await expect(page.getByText("Recent Captures (1)")).toBeVisible();
    await expect(page.getByText("Paid 75 tea")).toBeVisible();
  });

  test("Vault Note detail sheet puts primary Edit Note before subordinate Delete Note with 5s Undo (CLOSE-10)", async ({
    page,
  }) => {
    await openAppRoot(page);

    await page.getByLabel("Capture note or transaction").fill("Wifi pin 9021 #home");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("save-celebration")).toBeVisible();

    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /Open note: Wifi pin 9021 #home/i }).click();

    const noteSheet = page.getByTestId("vault-note-sheet");
    await expect(noteSheet).toBeVisible();

    const actionButtons = noteSheet.getByTestId("note-sheet-actions").locator("button");
    await expect(actionButtons).toHaveCount(2);
    await expect(actionButtons.nth(0)).toHaveText(/Edit Note/);
    await expect(actionButtons.nth(0)).toHaveClass(/nv-btn-primary/);
    await expect(actionButtons.nth(1)).toHaveText(/Delete Note/);
    await expect(actionButtons.nth(1)).toHaveClass(/nv-btn-tertiary/);

    const editBox = await actionButtons.nth(0).boundingBox();
    const deleteBox = await actionButtons.nth(1).boundingBox();
    expect(editBox && deleteBox && editBox.y < deleteBox.y).toBe(true);

    await noteSheet.getByTestId("note-sheet-delete-btn").click();
    await expect(noteSheet).toHaveCount(0);
    await expect(page.getByText("Wifi pin 9021 #home")).toHaveCount(0);

    await expect(page.getByTestId("toast-undo-btn")).toBeVisible();
    await page.getByTestId("toast-undo-btn").click();
    await expect(page.getByText("Wifi pin 9021 #home")).toBeVisible();
  });

  test("sitemap.xml derives dynamic build-time lastmod rather than hardcoded 2026-12-18 (LIVE-04)", async ({
    page,
  }) => {
    const res = await page.request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("/privacy/</loc>");
    expect(xml).toContain("/terms/</loc>");
    expect(xml).toContain("/delete-account/</loc>");
    expect(xml).not.toContain("2026-12-18T00:00:00.000Z");
    const lastmods = Array.from(xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)).map((m) => m[1]);
    expect(lastmods.length).toBe(4);
    for (const stamp of lastmods) {
      expect(Date.parse(stamp)).toBeGreaterThan(Date.parse("2026-12-19T00:00:00.000Z"));
    }
  });

  test("Failed voice attempt shows calm cooldown notice and does not tag next typed save as VOICE (HW-02)", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      class FailingSpeechRecognition {
        lang = "en-IN";
        interimResults = true;
        continuous = false;
        maxAlternatives = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((e: { error?: string }) => void) | null = null;
        onresult: ((e: unknown) => void) | null = null;
        start() {
          this.onstart?.();
          setTimeout(() => {
            this.onerror?.({ error: "no-speech" });
            this.onend?.();
          }, 25);
        }
        stop() {
          this.onend?.();
        }
      }
      Object.defineProperty(window, "SpeechRecognition", {
        value: FailingSpeechRecognition,
        configurable: true,
      });
    });

    await openAppRoot(page);
    await page.getByRole("button", { name: /^Speak$/i }).click();
    await page.getByTestId("confirm-mic-rationale-btn").click();
    await expect(page.getByTestId("voice-status-banner")).toHaveText(
      "Give it a second and try again."
    );
    await expect(page.getByRole("button", { name: /^Speak$/i })).toBeVisible();

    await page.getByLabel("Capture note or transaction").fill("Paid 240 chai");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("save-celebration")).toBeVisible();

    const drops = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open("nisvoice-local-db", 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const snap = await new Promise<{ drops?: Array<{ source?: string; rawText?: string }> }>((resolve, reject) => {
        const tx = db.transaction("workspace", "readonly");
        const req = tx.objectStore("workspace").get("primary");
        req.onsuccess = () => resolve((req.result as { drops?: Array<{ source?: string; rawText?: string }> }) ?? {});
        req.onerror = () => reject(req.error);
      });
      return snap.drops ?? [];
    });
    expect(drops[0]?.rawText).toBe("Paid 240 chai");
    expect(drops[0]?.source).toBe("text");
  });

  test("OEM battery-whitelist guidance shows once after accepting alerts, persists dismissal, and stays reachable in Advanced Settings (HW-03)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // Creating first reminder shows notification permission rationale first, NOT battery prompt yet
    await page.getByLabel("Capture note or transaction").fill("Hotstar 7 day trial ends Sunday 6pm");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("notif-rationale-banner")).toBeVisible();
    await expect(page.getByTestId("battery-whitelist-prompt")).toHaveCount(0);

    // Accepting alert permission surfaces one-time OEM battery whitelist guidance
    await page.getByTestId("confirm-notif-rationale-btn").click();
    const batteryPrompt = page.getByTestId("battery-whitelist-prompt");
    await expect(batteryPrompt).toBeVisible();
    await expect(batteryPrompt).toContainText(/vivo, Oppo, Realme, Xiaomi/i);

    // Dismissing marks batteryWhitelistPromptShown=true so second reminder does not re-trigger it
    await page.getByTestId("dismiss-battery-prompt-btn").click();
    await expect(batteryPrompt).toHaveCount(0);

    await page.getByLabel("Capture note or transaction").fill("Prime 5 day trial ends Friday");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByTestId("battery-whitelist-prompt")).toHaveCount(0);

    // Still reachable from Settings -> Advanced
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    await expect(advSheet).toBeVisible();
    const advBatteryBtn = advSheet.getByTestId("advanced-battery-settings-btn");
    await expect(advBatteryBtn).toBeVisible();
    await advBatteryBtn.click();
    await expect(
      page.getByTestId("undo-toast")
    ).toContainText(/Allow background usage/i);
  });

  test("Hinglish parsing works without pre-selecting language and Voice Language discloses best-effort behavior (LANG-01..03)", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      class FakeSpeech {
        lang = "";
        interimResults = false;
        continuous = false;
        maxAlternatives = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((ev: { error?: string }) => void) | null = null;
        onresult: (() => void) | null = null;
        start() {
          this.onstart?.();
        }
        stop() {
          this.onend?.();
        }
      }
      (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeSpeech;
    });

    await openAppRoot(page);

    // Hinglish input works immediately with zero Settings configuration
    await page
      .getByLabel("Capture note or transaction")
      .fill(
        "Paid 500 rupaye Swiggy ko, Kal shaam 6 baje dentist jaana hai, Rohan se 400 udhaar hai dinner ka, Yaad rakhna gate code 4491"
      );
    await expect(page.getByTestId("save-drop-btn")).toContainText("Save (4)");
    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByRole("button", { name: "₹500 Today" })).toBeVisible();
    await expect(page.getByRole("button", { name: "1 Friends" })).toBeVisible();
    await expect(page.getByRole("button", { name: "1 Schedule" })).toBeVisible();

    // First-time Speak tap shows one-time dismissible best-effort Hinglish hint
    await page.getByRole("button", { name: "Speak", exact: true }).click();
    await page.getByTestId("confirm-mic-rationale-btn").click();
    const hintBanner = page.getByTestId("hinglish-hint-banner");
    await expect(hintBanner).toBeVisible();
    await expect(hintBanner).toContainText(/best-effort/i);
    await page.getByTestId("dismiss-hinglish-hint-btn").click();
    await expect(hintBanner).toHaveCount(0);

    // Stop active speech session and verify tip stays dismissed on second Speak tap
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await page.getByRole("button", { name: "Speak", exact: true }).click();
    await expect(hintBanner).toHaveCount(0);

    // Settings -> Advanced keeps optional locale override with honest best-effort note
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    await expect(advSheet.getByLabel("Voice Recognition Language")).toHaveValue("en-IN");
    await expect(advSheet).toContainText(/best-effort/i);
  });

  test("First-run walkthrough renders before Capture hero, supports Skip/Next/Reload suppression, and replays from Advanced Settings (TUTORIAL-01)", async ({
    page,
  }) => {
    await page.goto("/");
    const walkthrough = page.getByTestId("onboarding-walkthrough");
    await expect(walkthrough).toBeVisible();
    await expect(page.getByTestId("onboarding-step-label")).toHaveText("1 / 6");
    await expect(walkthrough).toContainText(/Say or type one sentence/i);

    for (let i = 0; i < 5; i++) {
      await page.getByTestId("onboarding-next-btn").click();
    }
    await expect(page.getByTestId("onboarding-step-label")).toHaveText("6 / 6");
    await expect(walkthrough).toContainText(/Ready\? Say your first thing/i);
    await page.getByTestId("onboarding-finish-btn").click();

    await expect(walkthrough).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Tap & Speak Your First Capture/i })).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("capture-screen")).toBeVisible();
    await expect(walkthrough).toHaveCount(0);

    // Replay from Settings -> Advanced and verify TUTORIAL-02 Hinglish Capture step & Skip in dark mode
    await page.emulateMedia({ colorScheme: "dark" });
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    await page.getByTestId("advanced-replay-walkthrough-btn").click();
    await expect(walkthrough).toBeVisible();
    await page.getByTestId("onboarding-next-btn").click();
    await expect(page.getByTestId("onboarding-step-label")).toHaveText("2 / 6");
    await expect(walkthrough).toContainText(
      /Speak naturally — in English, Hindi, or a mix of both\./i
    );
    await expect(walkthrough).toContainText(/No Settings setup required/i);
    await page.getByTestId("onboarding-skip-btn").click();
    await expect(walkthrough).toHaveCount(0);
    await expect(page.getByTestId("capture-screen")).toBeVisible();
  });

  test("Contextual micro-tutorials appear once on Groups and Vault Lock & Backups and dismiss permanently (TUTORIAL-03)", async ({
    page,
  }) => {
    await openAppRoot(page);

    // First visit to Money -> Groups shows contextual micro-tip
    await page.getByTestId("nav-tab-money").click();
    await page.getByRole("button", { name: "Groups", exact: true }).click();
    const groupsTip = page.getByTestId("groups-micro-tip");
    await expect(groupsTip).toBeVisible();
    await expect(groupsTip).toContainText(/Who Pays Whom/i);
    await page.getByTestId("dismiss-groups-tip-btn").click();
    await expect(groupsTip).toHaveCount(0);

    // Re-visiting Groups or reloading keeps tip dismissed
    await page.getByRole("button", { name: "Friends", exact: true }).click();
    await page.getByRole("button", { name: "Groups", exact: true }).click();
    await expect(groupsTip).toHaveCount(0);

    // First visit to Vault -> Lock & Backups shows contextual micro-tip
    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /Lock & Backups/i }).click();
    const vaultTip = page.getByTestId("vault-security-micro-tip");
    await expect(vaultTip).toBeVisible();
    await expect(vaultTip).toContainText(/PBKDF2-SHA256/i);
    await page.getByTestId("dismiss-vault-tip-btn").click();
    await expect(vaultTip).toHaveCount(0);

    // Reload preserves permanent dismissal on both screens
    await page.reload();
    await page.getByTestId("nav-tab-money").click();
    await page.getByRole("button", { name: "Groups", exact: true }).click();
    await expect(groupsTip).toHaveCount(0);
    await page.getByTestId("nav-tab-vault").click();
    await page.getByRole("button", { name: /Lock & Backups/i }).click();
    await expect(vaultTip).toHaveCount(0);
  });

  test("Minimal-token AI fallback refines partial-reimbursement sentences into editable preview without calling AI for simple notes or failing loudly (AI-FALLBACK-01)", async ({
    page,
  }) => {
    let aiRequests = 0;
    let mockMode: "chai-split" | "error" = "chai-split";

    await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
      aiRequests += 1;
      if (mockMode === "error") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { message: "Simulated server failure" } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "int-fallback-1",
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    amount: 500,
                    title: "chai",
                    category: "Food & Dining",
                    owedByPerson: "Pratham",
                    owedAmount: 250,
                  }),
                },
              ],
            },
          ],
        }),
      });
    });

    await openAppRoot(page);

    // 1. Advanced Settings discloses targeted quota usage
    await page.getByTestId("open-settings-btn").click();
    await page.getByTestId("settings-advanced-row").click();
    const advSheet = page.getByTestId("advanced-settings-sheet");
    await expect(advSheet).toContainText(
      /small, targeted AI request only for complex sentences/i
    );
    await expect(advSheet).toContainText(/not on every capture/i);

    await advSheet.getByLabel("Gemini API key", { exact: true }).fill("AIzaSyMockKeyForFallback01");
    await advSheet.getByRole("button", { name: "Save", exact: true }).click();
    await advSheet.getByRole("button", { name: "Done", exact: true }).click();

    const composer = page.getByLabel("Capture note or transaction");

    // 2. Non-financial note must trigger ZERO AI requests
    await composer.fill("Yaad rakhna gate code 4491");
    await page.waitForTimeout(650);
    expect(aiRequests).toBe(0);

    // 3. Normal locally-parsed expense must trigger ZERO AI requests
    await composer.fill("Paid 240 petrol via UPI");
    await page.waitForTimeout(650);
    expect(aiRequests).toBe(0);

    // 4. Reported partial-reimbursement sentence triggers 1 targeted AI fallback into editable preview (NOT auto-saved)
    await composer.fill(
      "Maine chai ke 500 rupaye diye, usme se 250 Pratham ke paas se lene hain"
    );
    const preview = page.getByTestId("live-preview-card");
    await expect(preview.getByTestId("ai-fallback-badge")).toBeVisible();
    await expect(preview).toContainText("Chai");
    await expect(preview).toContainText("₹500");
    await expect(preview).toContainText("Pratham · owes you");
    await expect(preview).toContainText("₹250");
    expect(aiRequests).toBe(1);

    // Not saved yet until user confirms
    await expect(page.getByText(/RECENT CAPTURES/i)).toHaveCount(0);

    // Editable in EditEntrySheet before saving
    await preview.getByRole("button", { name: "Edit draft Pratham · owes you" }).click();
    const editSheet = page.getByTestId("edit-entry-sheet");
    await expect(editSheet).toBeVisible();
    await editSheet.getByLabel("Note").fill("Office chai split");
    await editSheet.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editSheet).toHaveCount(0);
    await expect(preview).toContainText("Office chai split");

    await page.getByTestId("save-drop-btn").click();
    await expect(page.getByRole("button", { name: "₹500 Today" })).toBeVisible();
    await expect(page.getByRole("button", { name: "1 Friends" })).toBeVisible();

    // 5. Failed API fallback fails silently into existing Note draft with zero error alert shown
    mockMode = "error";
    await composer.fill("Remember that paid 500 for chai Pratham share 250");
    await expect(preview).toContainText(/Remember that paid 500 for chai Pratham share 250/i);
    await expect.poll(() => aiRequests).toBe(2);
    await expect(preview.getByTestId("ai-fallback-checking")).toHaveCount(0);
    await expect(page.getByTestId("voice-status-banner")).toHaveCount(0);
    await expect(preview).toContainText("#note");
  });
});
