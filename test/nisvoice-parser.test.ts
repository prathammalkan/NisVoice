import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractMoneyAmount,
  parseClause,
  parseDropInput,
  resolveDateTime,
  splitIntoClauses,
} from '../src/lib/nisvoice/parser.ts';
import {
  COMPLEX_REPARSE_SYSTEM_INSTRUCTION,
  GEMINI_FAST_MODEL,
  hasLikelyMoneyContent,
  reparseComplexClauseWithAi,
  shouldAttemptComplexAiFallback,
  smartParseDropWithOptionalAi,
} from '../src/lib/nisvoice/ai-parser.ts';

const FIXED_NOW = new Date('2026-12-16T10:00:00.000Z');

test('NV-P01: splits messy 4-pillar sentence cleanly without breaking decimals or split lists', () => {
  const input =
    'Paid 240.50 on petrol via UPI, Aman owes me 800 for dinner, remind me cancel Netflix trial Friday 6pm, gate code 4491';
  const result = parseDropInput(input, FIXED_NOW);

  assert.equal(result.clauses.length, 4);
  assert.equal(result.drafts.length, 4);

  const [spend, iou, reminder, note] = result.drafts;
  assert.equal(spend.kind, 'spend');
  if (spend.kind === 'spend') {
    assert.equal(spend.amount, 240.5);
    assert.equal(spend.direction, 'expense');
    assert.equal(spend.paymentMode, 'upi');
    assert.equal(spend.category, 'Transport & Fuel');
  }

  assert.equal(iou.kind, 'iou');
  if (iou.kind === 'iou') {
    assert.equal(iou.person, 'Aman');
    assert.equal(iou.direction, 'owed_to_me');
    assert.equal(iou.amount, 800);
    assert.equal(iou.note, 'dinner');
  }

  assert.equal(reminder.kind, 'reminder');
  if (reminder.kind === 'reminder') {
    assert.equal(reminder.reminderKind, 'trial_exit');
    assert.ok(reminder.alertOffsetsHours.includes(48));
    assert.ok(new Date(reminder.dueAt).getTime() > FIXED_NOW.getTime());
  }

  assert.equal(note.kind, 'note');
  if (note.kind === 'note') {
    assert.ok(note.tags.includes('code'));
    assert.match(note.content, /4491/);
  }
});

test('NV-P02: extracts Indian currency formats (₹, Rs., /-, k, lakh) and ignores codes/times', () => {
  assert.equal(extractMoneyAmount('₹1,250.50 groceries').amount, 1250.5);
  assert.equal(extractMoneyAmount('Rs. 450 lunch').amount, 450);
  assert.equal(extractMoneyAmount('240/- auto').amount, 240);
  assert.equal(extractMoneyAmount('Got 2.5k cashback').amount, 2500);
  assert.equal(extractMoneyAmount('Salary 1.2 lakh credited').amount, 120000);
  assert.equal(extractMoneyAmount('gate code 4491').amount, null);
  assert.equal(extractMoneyAmount('call dentist at 6pm tomorrow').amount, null);
});

test('NV-P03: handles multi-way group splits with comma-separated names cleanly', () => {
  const clauses = splitIntoClauses('Split 1200 dinner with Aman, Riya');
  assert.equal(clauses.length, 1);

  const result = parseDropInput('Split 1200 dinner with Aman, Riya', FIXED_NOW);
  assert.equal(result.drafts.length, 2);

  for (const draft of result.drafts) {
    assert.equal(draft.kind, 'iou');
    if (draft.kind === 'iou') {
      assert.equal(draft.amount, 400); // 1200 / 3 people (user + Aman + Riya)
      assert.equal(draft.direction, 'owed_to_me');
      assert.equal(draft.note, 'dinner');
    }
  }
});

test('NV-P04: distinguishes I-owe vs Owed-to-me IOU directions accurately', () => {
  const [oweDraft] = parseClause('I owe Riya 500 for movie tickets', FIXED_NOW);
  assert.equal(oweDraft.kind, 'iou');
  if (oweDraft.kind === 'iou') {
    assert.equal(oweDraft.direction, 'i_owe');
    assert.equal(oweDraft.person, 'Riya');
    assert.equal(oweDraft.amount, 500);
  }

  const [borrowDraft] = parseClause('Borrowed 300 from Vikram', FIXED_NOW);
  assert.equal(borrowDraft.kind, 'iou');
  if (borrowDraft.kind === 'iou') {
    assert.equal(borrowDraft.direction, 'i_owe');
    assert.equal(borrowDraft.person, 'Vikram');
    assert.equal(borrowDraft.amount, 300);
  }

  const [lentDraft] = parseClause('Lent 1500 to Kabir', FIXED_NOW);
  assert.equal(lentDraft.kind, 'iou');
  if (lentDraft.kind === 'iou') {
    assert.equal(lentDraft.direction, 'owed_to_me');
    assert.equal(lentDraft.person, 'Kabir');
    assert.equal(lentDraft.amount, 1500);
  }
});

test('NV-P05: creates dual spend + warranty reminder when buying item with warranty', () => {
  const drafts = parseClause('Bought Sony earbuds 3500 with 1 year warranty', FIXED_NOW);
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].kind, 'spend');
  assert.equal(drafts[1].kind, 'reminder');

  if (drafts[0].kind === 'spend') {
    assert.equal(drafts[0].amount, 3500);
    assert.equal(drafts[0].category, 'Shopping');
  }
  if (drafts[1].kind === 'reminder') {
    assert.equal(drafts[1].reminderKind, 'warranty_expiry');
    const dueYear = new Date(drafts[1].dueAt).getFullYear();
    assert.equal(dueYear, 2027);
  }
});

test('NV-P06: distinguishes future bill due reminders from already-paid bills', () => {
  const [futureBill] = parseClause('Pay electricity bill 1800 tomorrow 10am', FIXED_NOW);
  assert.equal(futureBill.kind, 'reminder');
  if (futureBill.kind === 'reminder') {
    assert.equal(futureBill.reminderKind, 'bill_due');
  }

  const [paidBill] = parseClause('Paid 1800 electricity bill via GPay', FIXED_NOW);
  assert.equal(paidBill.kind, 'spend');
  if (paidBill.kind === 'spend') {
    assert.equal(paidBill.amount, 1800);
    assert.equal(paidBill.paymentMode, 'upi');
    assert.equal(paidBill.category, 'Bills & Utilities');
  }
});

test('NV-P07: resolves natural relative times, durations, and dates reliably', () => {
  const in2Hrs = resolveDateTime('call plumber in 2 hours', FIXED_NOW);
  assert.equal(in2Hrs.precision, 'exact_time');
  assert.equal(
    new Date(in2Hrs.dueAt).getTime() - FIXED_NOW.getTime(),
    2 * 3_600_000
  );

  const trial7d = resolveDateTime('Spotify 7 day free trial', FIXED_NOW);
  assert.equal(trial7d.precision, 'duration_end');
  const diffDays = Math.round(
    (new Date(trial7d.dueAt).getTime() - FIXED_NOW.getTime()) / 86_400_000
  );
  assert.equal(diffDays, 7);
});

test('NV-P08: preserves food phrases with "and" while splitting independent actions with "and"', () => {
  const singleFood = splitIntoClauses('Tea and snacks 65 cash');
  assert.equal(singleFood.length, 1);

  const multiAction = splitIntoClauses('Tea and snacks 65 cash and remind me call mom at 8pm');
  assert.equal(multiAction.length, 2);
});

test('NV-P09: AUD-004 handles Indian lakh commas, negatives, 24h time, split with reason, paid-for person, and invalid dates', () => {
  // a) Indian lakh/crore grouping
  const lakhRes = parseDropInput('Paid 1,00,000 rent via UPI', FIXED_NOW);
  assert.equal(lakhRes.clauses.length, 1);
  assert.equal(lakhRes.drafts.length, 1);
  assert.equal(lakhRes.drafts[0].kind, 'spend');
  if (lakhRes.drafts[0].kind === 'spend') {
    assert.equal(lakhRes.drafts[0].amount, 100000);
    assert.equal(lakhRes.drafts[0].paymentMode, 'upi');
  }

  // b) Negative amounts must not silently flip positive
  const negRes = parseDropInput('Paid -200 dinner', FIXED_NOW);
  assert.equal(negRes.drafts.length, 0);
  assert.ok((negRes.warnings?.length ?? 0) >= 1);

  // c) 24-hour clock without "at"
  const timeRes = parseDropInput('Call mom 18:30 tomorrow', FIXED_NOW);
  assert.equal(timeRes.drafts.length, 1);
  assert.equal(timeRes.drafts[0].kind, 'reminder');
  if (timeRes.drafts[0].kind === 'reminder') {
    assert.equal(timeRes.drafts[0].duePrecision, 'exact_time');
    assert.equal(timeRes.drafts[0].title, 'Call mom');
    const due = new Date(timeRes.drafts[0].dueAt);
    assert.equal(due.getHours(), 18);
    assert.equal(due.getMinutes(), 30);
  }

  // d) Multi-person split preserving name after "for dinner, Riya"
  const splitRes = parseDropInput('Split 1200 with Aman for dinner, Riya', FIXED_NOW);
  assert.equal(splitRes.drafts.length, 2);
  const people = splitRes.drafts.map((d) => (d.kind === 'iou' ? d.person : '')).sort();
  assert.deepEqual(people, ['Aman', 'Riya']);
  if (splitRes.drafts[0].kind === 'iou') {
    assert.equal(splitRes.drafts[0].amount, 400);
  }

  // e) "Paid 500 for Aman" => owed_to_me IOU (while merchant spends stay spend)
  const paidForAman = parseDropInput('Paid 500 for Aman', FIXED_NOW);
  assert.equal(paidForAman.drafts.length, 1);
  assert.equal(paidForAman.drafts[0].kind, 'iou');
  if (paidForAman.drafts[0].kind === 'iou') {
    assert.equal(paidForAman.drafts[0].direction, 'owed_to_me');
    assert.equal(paidForAman.drafts[0].person, 'Aman');
    assert.equal(paidForAman.drafts[0].amount, 500);
  }
  const paidForNetflix = parseDropInput('Paid 500 for Netflix', FIXED_NOW);
  assert.equal(paidForNetflix.drafts[0].kind, 'spend');

  // f) Invalid calendar date 31/02/2026 rejected instead of rolling to Mar 3
  const invalidDateRes = parseDropInput('Remind me dentist on 31/02/2026', FIXED_NOW);
  assert.equal(invalidDateRes.drafts.length, 0);
  assert.ok((invalidDateRes.warnings?.length ?? 0) >= 1);
  assert.match(invalidDateRes.warnings?.[0] ?? '', /31\/02\/2026/);
});

test('NV-P10: AUD-015 respects dynamic USD currency, preserves yesterday spend occurredAt, and sets category enum in AI schema', async () => {
  let capturedPrompt = '';
  let capturedCategoryEnum: string[] | undefined;

  const aiRes = await smartParseDropWithOptionalAi(
    'Paid $24.50 lunch yesterday',
    'AIzaSyDummyKeyForUnitTest1234',
    FIXED_NOW,
    {
      currency: 'USD',
      createInteraction: async (params) => {
        capturedPrompt = params.system_instruction;
        const schemaProps = (
          params.response_format.schema.properties as {
            actions: { items: { properties: { category: { enum?: string[] } } } };
          }
        ).actions.items.properties;
        capturedCategoryEnum = schemaProps.category.enum;
        return {
          output_text: JSON.stringify({
            actions: [
              {
                kind: 'spend',
                title: 'Lunch',
                amount: 24.5,
                currency: 'USD',
                direction: 'expense',
                category: 'Food & Dining',
                paymentMode: 'card',
                occurredAt: '2026-12-15T12:00:00.000Z',
                rawClause: 'Paid $24.50 lunch yesterday',
              },
            ],
          }),
        };
      },
    }
  );

  assert.equal(aiRes.usedAi, true);
  assert.match(capturedPrompt, /USD/);
  assert.equal(capturedPrompt.includes('INR (rupees)'), false);
  assert.ok(Array.isArray(capturedCategoryEnum) && capturedCategoryEnum.includes('Food & Dining'));
  assert.equal(aiRes.result.drafts[0].kind, 'spend');
  if (aiRes.result.drafts[0].kind === 'spend') {
    assert.equal(aiRes.result.drafts[0].currency, 'USD');
    assert.equal(aiRes.result.drafts[0].occurredAt, '2026-12-15T12:00:00.000Z');
  }
});

test('NV-P11: AUD-030 resolves "this <weekday>" vs "next <weekday>" consistently across week boundaries', () => {
  const daysBetween = (laterIso: string, anchor: Date) =>
    Math.round(
      (new Date(laterIso).setHours(0, 0, 0, 0) - new Date(anchor).setHours(0, 0, 0, 0)) / 86_400_000
    );

  // Anchor: Wednesday 2026-12-16
  assert.equal(daysBetween(resolveDateTime('remind me call dentist this Monday', FIXED_NOW).dueAt, FIXED_NOW), 5);
  assert.equal(daysBetween(resolveDateTime('remind me call dentist next Monday', FIXED_NOW).dueAt, FIXED_NOW), 12);
  assert.equal(daysBetween(resolveDateTime('remind me pay utility Sunday', FIXED_NOW).dueAt, FIXED_NOW), 4);
  assert.equal(daysBetween(resolveDateTime('remind me pay utility next Sunday', FIXED_NOW).dueAt, FIXED_NOW), 11);
  assert.equal(daysBetween(resolveDateTime('remind me meet Aman Friday', FIXED_NOW).dueAt, FIXED_NOW), 2);
  assert.equal(daysBetween(resolveDateTime('remind me meet Aman next Friday', FIXED_NOW).dueAt, FIXED_NOW), 9);
  assert.equal(daysBetween(resolveDateTime('remind me review next Wednesday', FIXED_NOW).dueAt, FIXED_NOW), 7);

  // Anchor: Friday 2026-12-18 (previously broken for Sunday=0 and Monday=1 vs wantedDay > currentDay)
  const fridayNow = new Date('2026-12-18T10:00:00.000Z');
  assert.equal(daysBetween(resolveDateTime('remind me Sunday', fridayNow).dueAt, fridayNow), 2);
  assert.equal(daysBetween(resolveDateTime('remind me next Sunday', fridayNow).dueAt, fridayNow), 9);
  assert.equal(daysBetween(resolveDateTime('remind me this Monday', fridayNow).dueAt, fridayNow), 3);
  assert.equal(daysBetween(resolveDateTime('remind me next Monday', fridayNow).dueAt, fridayNow), 10);

  const parsed = parseDropInput('remind me call dentist next Monday at 5pm', FIXED_NOW);
  assert.equal(parsed.drafts[0]?.kind, 'reminder');
  if (parsed.drafts[0]?.kind === 'reminder') {
    assert.equal(parsed.drafts[0].title, 'Call dentist');
  }
});

test('NV-P12: VER-001 rejects negative signs placed before or after currency symbols', () => {
  for (const raw of [
    'Paid -₹500 lunch',
    'Paid -Rs. 500 lunch',
    'Paid -$50 lunch',
    'Paid ₹-500 lunch',
    'Paid -200 dinner',
  ]) {
    const res = parseDropInput(raw, FIXED_NOW);
    assert.equal(res.drafts.length, 0, `Expected 0 drafts for negative input: ${raw}`);
    assert.ok((res.warnings?.length ?? 0) >= 1, `Expected warning for negative input: ${raw}`);
  }
  const trialRes = parseDropInput('Spotify 30-day free trial', FIXED_NOW);
  assert.equal(trialRes.drafts[0]?.kind, 'reminder');
});

test('NV-P13: VER-002 retains >3-word comma segments and multi-word names in split lists without detaching stray notes', () => {
  const fourWay = parseDropInput('Split 2400 dinner with Aman, Riya, Kabir and Neha for Goa trip', FIXED_NOW);
  assert.equal(fourWay.drafts.length, 4);
  assert.deepEqual(
    fourWay.drafts.map((d) => (d.kind === 'iou' ? d.person : d.kind)),
    ['Aman', 'Riya', 'Kabir', 'Neha']
  );
  for (const d of fourWay.drafts) {
    assert.equal(d.kind, 'iou');
    if (d.kind === 'iou') assert.equal(d.amount, 480); // 2400 / 5 (payer + 4 others)
  }

  const threeWayWithReason = parseDropInput('Split 1500 with Aman, Riya, Kabir for team lunch yesterday', FIXED_NOW);
  assert.equal(threeWayWithReason.drafts.length, 3);
  assert.deepEqual(
    threeWayWithReason.drafts.map((d) => (d.kind === 'iou' ? d.person : d.kind)),
    ['Aman', 'Riya', 'Kabir']
  );
  for (const d of threeWayWithReason.drafts) {
    assert.equal(d.kind, 'iou');
    if (d.kind === 'iou') {
      assert.equal(d.amount, 375); // 1500 / 4 (payer + 3 others)
      assert.equal(d.note, 'team lunch yesterday');
    }
  }

  const fullNamesSplit = parseDropInput('Split 2400 with Aman Roy, Riya, Kabir Sen and Neha', FIXED_NOW);
  assert.deepEqual(
    fullNamesSplit.drafts.map((d) => (d.kind === 'iou' ? d.person : d.kind)),
    ['Aman Roy', 'Riya', 'Kabir Sen', 'Neha']
  );

  // Separate clause after split still detaches cleanly
  const splitPlusNote = parseDropInput('Split 1200 dinner with Aman, Riya, gate code 4491', FIXED_NOW);
  assert.equal(splitPlusNote.drafts.length, 3);
  assert.equal(splitPlusNote.drafts[2]?.kind, 'note');
});

test('NV-P14: VER-003 resolves 24:00 boundary time as next midnight and preserves 00:00 handling', () => {
  const cutoff = parseDropInput('Midnight cutoff 24:00', FIXED_NOW);
  assert.equal(cutoff.drafts.length, 1);
  assert.equal(cutoff.drafts[0]?.kind, 'reminder');
  if (cutoff.drafts[0]?.kind === 'reminder') {
    assert.equal(cutoff.drafts[0].duePrecision, 'exact_time');
    assert.equal(cutoff.drafts[0].title, 'Midnight cutoff');
    const due = new Date(cutoff.drafts[0].dueAt);
    assert.equal(due.getHours(), 0);
    assert.equal(due.getMinutes(), 0);
    assert.ok(due.getTime() > FIXED_NOW.getTime());
  }

  const zeroZero = parseDropInput('Backup script 00:00', FIXED_NOW);
  assert.equal(zeroZero.drafts[0]?.kind, 'reminder');
  if (zeroZero.drafts[0]?.kind === 'reminder') {
    assert.equal(zeroZero.drafts[0].duePrecision, 'exact_time');
    const due = new Date(zeroZero.drafts[0].dueAt);
    assert.equal(due.getHours(), 0);
    assert.equal(due.getMinutes(), 0);
  }
});

test('NV-P15: FINAL-03 extracts explicit USD, EUR, GBP, and AED symbols while keeping bare numbers agnostic', () => {
  const usdSpend = parseDropInput('Paid $20 lunch', FIXED_NOW);
  assert.equal(usdSpend.drafts.length, 1);
  assert.equal(usdSpend.drafts[0]?.kind, 'spend');
  if (usdSpend.drafts[0]?.kind === 'spend') {
    assert.equal(usdSpend.drafts[0].amount, 20);
    assert.equal(usdSpend.drafts[0].currency, 'USD');
  }

  const eurSpend = parseDropInput('€45 museum ticket', FIXED_NOW);
  assert.equal(eurSpend.drafts[0]?.kind, 'spend');
  if (eurSpend.drafts[0]?.kind === 'spend') {
    assert.equal(eurSpend.drafts[0].amount, 45);
    assert.equal(eurSpend.drafts[0].currency, 'EUR');
  }

  const gbpSpend = parseDropInput('£12.50 coffee', FIXED_NOW);
  assert.equal(gbpSpend.drafts[0]?.kind, 'spend');
  if (gbpSpend.drafts[0]?.kind === 'spend') {
    assert.equal(gbpSpend.drafts[0].amount, 12.5);
    assert.equal(gbpSpend.drafts[0].currency, 'GBP');
  }

  const aedSpend = parseDropInput('Paid AED 150 taxi', FIXED_NOW);
  assert.equal(aedSpend.drafts[0]?.kind, 'spend');
  if (aedSpend.drafts[0]?.kind === 'spend') {
    assert.equal(aedSpend.drafts[0].amount, 150);
    assert.equal(aedSpend.drafts[0].currency, 'AED');
  }

  const usdSplit = parseDropInput('Split $60 dinner with Aman, Riya', FIXED_NOW);
  assert.equal(usdSplit.drafts.length, 2);
  for (const d of usdSplit.drafts) {
    assert.equal(d.kind, 'iou');
    if (d.kind === 'iou') {
      assert.equal(d.currency, 'USD');
      assert.equal(d.amount, 20);
    }
  }

  const bareSpend = parseDropInput('Paid 200 coffee', FIXED_NOW);
  assert.equal(bareSpend.drafts[0]?.kind, 'spend');
  if (bareSpend.drafts[0]?.kind === 'spend') {
    assert.equal(bareSpend.drafts[0].currency, undefined);
  }
});

test('NV-P16: preserves 1900-2099 amounts, paid-to-person, wifi/travel expenses, and paid bills with timestamps', () => {
  const paidHarpal = parseDropInput('paid 2000 to harpal', FIXED_NOW);
  assert.equal(paidHarpal.drafts.length, 1);
  assert.equal(paidHarpal.drafts[0]?.kind, 'spend');
  if (paidHarpal.drafts[0]?.kind === 'spend') {
    assert.equal(paidHarpal.drafts[0].amount, 2000);
    assert.equal(paidHarpal.drafts[0].direction, 'expense');
    assert.equal(paidHarpal.drafts[0].title, 'Harpal');
  }

  const sentUpi = parseDropInput('sent 1999 to ravi via gpay', FIXED_NOW);
  assert.equal(sentUpi.drafts[0]?.kind, 'spend');
  if (sentUpi.drafts[0]?.kind === 'spend') {
    assert.equal(sentUpi.drafts[0].amount, 1999);
    assert.equal(sentUpi.drafts[0].paymentMode, 'upi');
    assert.equal(sentUpi.drafts[0].title, 'Ravi');
  }

  const split2000 = parseDropInput('Split 2000 dinner with Aman', FIXED_NOW);
  assert.equal(split2000.drafts[0]?.kind, 'iou');
  if (split2000.drafts[0]?.kind === 'iou') {
    assert.equal(split2000.drafts[0].amount, 1000);
  }

  const wifiBill = parseDropInput('Paid 799 wifi bill', FIXED_NOW);
  assert.equal(wifiBill.drafts[0]?.kind, 'spend');
  if (wifiBill.drafts[0]?.kind === 'spend') {
    assert.equal(wifiBill.drafts[0].amount, 799);
    assert.equal(wifiBill.drafts[0].category, 'Bills & Utilities');
  }

  const wifiCode = parseDropInput('Flat Wi-Fi 5G passphrase: KaveriMist_2026', FIXED_NOW);
  assert.equal(wifiCode.drafts[0]?.kind, 'note');

  const flightSpend = parseDropInput('Booked flight 4500 to Goa', FIXED_NOW);
  assert.equal(flightSpend.drafts[0]?.kind, 'spend');
  if (flightSpend.drafts[0]?.kind === 'spend') {
    assert.equal(flightSpend.drafts[0].amount, 4500);
    assert.equal(flightSpend.drafts[0].category, 'Travel');
  }

  const paidBillTime = parseDropInput('Paid 1800 electricity bill at 8pm', FIXED_NOW);
  assert.equal(paidBillTime.drafts[0]?.kind, 'spend');
  if (paidBillTime.drafts[0]?.kind === 'spend') {
    assert.equal(paidBillTime.drafts[0].amount, 1800);
    assert.equal(paidBillTime.drafts[0].category, 'Bills & Utilities');
  }

  const futureYearReminder = parseDropInput('Renew passport 15 Jan 2028', FIXED_NOW);
  assert.equal(futureYearReminder.drafts[0]?.kind, 'reminder');
});

test('NV-P17: LANG-02 parses Hinglish spend, reminder, IOU, and note clauses cleanly', () => {
  const res = parseDropInput(
    'Paid 500 rupaye Swiggy ko, Kal shaam 6 baje dentist jaana hai, Rohan se 400 udhaar hai dinner ka, Yaad rakhna gate code 4491',
    FIXED_NOW
  );
  assert.equal(res.clauses.length, 4);
  assert.equal(res.drafts.length, 4);

  const [spend, reminder, iou, note] = res.drafts;
  assert.equal(spend.kind, 'spend');
  if (spend.kind === 'spend') {
    assert.equal(spend.amount, 500);
    assert.equal(spend.currency, 'INR');
    assert.equal(spend.direction, 'expense');
    assert.equal(spend.category, 'Food & Dining');
    assert.equal(spend.title, 'Swiggy');
  }

  assert.equal(reminder.kind, 'reminder');
  if (reminder.kind === 'reminder') {
    assert.equal(reminder.reminderKind, 'task');
    assert.equal(reminder.duePrecision, 'exact_time');
    const due = new Date(reminder.dueAt);
    assert.equal(due.getDate(), new Date(FIXED_NOW.getTime() + 86_400_000).getDate());
    assert.equal(due.getHours(), 18);
    assert.equal(due.getMinutes(), 0);
    assert.match(reminder.title, /Dentist/i);
  }

  assert.equal(iou.kind, 'iou');
  if (iou.kind === 'iou') {
    assert.equal(iou.person, 'Rohan');
    assert.equal(iou.direction, 'i_owe');
    assert.equal(iou.amount, 400);
    assert.equal(iou.note, 'dinner');
  }

  assert.equal(note.kind, 'note');
  if (note.kind === 'note') {
    assert.ok(note.tags.includes('code'));
    assert.match(note.content, /4491/);
  }
});

test('NV-P18: LANG-02 handles Hinglish spend verbs, IOU directions, and informal sau/hazaar amounts', () => {
  const kharch = parseDropInput('Petrol 2 hazaar kharch kiya via UPI', FIXED_NOW);
  assert.equal(kharch.drafts[0]?.kind, 'spend');
  if (kharch.drafts[0]?.kind === 'spend') {
    assert.equal(kharch.drafts[0].amount, 2000);
    assert.equal(kharch.drafts[0].category, 'Transport & Fuel');
    assert.equal(kharch.drafts[0].paymentMode, 'upi');
  }

  const wordAmount = parseDropInput('Chai paanch sau rupaye diya', FIXED_NOW);
  assert.equal(wordAmount.drafts[0]?.kind, 'spend');
  if (wordAmount.drafts[0]?.kind === 'spend') {
    assert.equal(wordAmount.drafts[0].amount, 500);
    assert.equal(wordAmount.drafts[0].category, 'Food & Dining');
  }

  const sauBare = parseDropInput('Auto sau rupaye diya', FIXED_NOW);
  assert.equal(sauBare.drafts[0]?.kind, 'spend');
  if (sauBare.drafts[0]?.kind === 'spend') {
    assert.equal(sauBare.drafts[0].amount, 100);
  }

  const owedToMe = parseDropInput('Rohan se 600 lena hai cab ka', FIXED_NOW);
  assert.equal(owedToMe.drafts[0]?.kind, 'iou');
  if (owedToMe.drafts[0]?.kind === 'iou') {
    assert.equal(owedToMe.drafts[0].person, 'Rohan');
    assert.equal(owedToMe.drafts[0].direction, 'owed_to_me');
    assert.equal(owedToMe.drafts[0].amount, 600);
  }

  const iOwe = parseDropInput('Aman ko 750 dena hai lunch ka', FIXED_NOW);
  assert.equal(iOwe.drafts[0]?.kind, 'iou');
  if (iOwe.drafts[0]?.kind === 'iou') {
    assert.equal(iOwe.drafts[0].person, 'Aman');
    assert.equal(iOwe.drafts[0].direction, 'i_owe');
    assert.equal(iOwe.drafts[0].amount, 750);
  }

  const baaki = parseDropInput('Priya par 300 baaki hai', FIXED_NOW);
  assert.equal(baaki.drafts[0]?.kind, 'iou');
  if (baaki.drafts[0]?.kind === 'iou') {
    assert.equal(baaki.drafts[0].person, 'Priya');
    assert.equal(baaki.drafts[0].direction, 'owed_to_me');
    assert.equal(baaki.drafts[0].amount, 300);
  }

  const hindiSplit = parseDropInput('1200 dinner Aman aur Riya ke saath split', FIXED_NOW);
  assert.equal(hindiSplit.drafts.length, 2);
  assert.equal(hindiSplit.drafts[0]?.kind, 'iou');
  if (hindiSplit.drafts[0]?.kind === 'iou') {
    assert.equal(hindiSplit.drafts[0].amount, 400);
    assert.equal(hindiSplit.drafts[0].direction, 'owed_to_me');
  }
});

test('NV-P19: LANG-02 resolves Devanagari numerals, Hindi time keywords, and bill reminders', () => {
  const devSpend = parseDropInput('५०० रुपये किराना खरीदा', FIXED_NOW);
  assert.equal(devSpend.drafts[0]?.kind, 'spend');
  if (devSpend.drafts[0]?.kind === 'spend') {
    assert.equal(devSpend.drafts[0].amount, 500);
    assert.equal(devSpend.drafts[0].currency, 'INR');
    assert.equal(devSpend.drafts[0].category, 'Groceries');
  }

  const devReminder = parseDropInput('कल सुबह ८ बजे दवाई लेना है', FIXED_NOW);
  assert.equal(devReminder.drafts[0]?.kind, 'reminder');
  if (devReminder.drafts[0]?.kind === 'reminder') {
    const due = new Date(devReminder.drafts[0].dueAt);
    assert.equal(due.getDate(), new Date(FIXED_NOW.getTime() + 86_400_000).getDate());
    assert.equal(due.getHours(), 8);
  }

  const parsoBill = parseDropInput('Parso bijli ka bill bharna hai', FIXED_NOW);
  assert.equal(parsoBill.drafts[0]?.kind, 'reminder');
  if (parsoBill.drafts[0]?.kind === 'reminder') {
    assert.equal(parsoBill.drafts[0].reminderKind, 'bill_due');
    const due = new Date(parsoBill.drafts[0].dueAt);
    assert.equal(due.getDate(), new Date(FIXED_NOW.getTime() + 2 * 86_400_000).getDate());
  }

  const nextWeek = parseDropInput('Agle hafte raat ko 9 baje papa ko call karna hai', FIXED_NOW);
  assert.equal(nextWeek.drafts[0]?.kind, 'reminder');
  if (nextWeek.drafts[0]?.kind === 'reminder') {
    const due = new Date(nextWeek.drafts[0].dueAt);
    assert.equal(due.getDate(), new Date(FIXED_NOW.getTime() + 7 * 86_400_000).getDate());
    assert.equal(due.getHours(), 21);
  }
});

test('NV-P20: LANG-02 safely falls back to editable Vault Note for ambiguous Hindi/Hinglish phrases', () => {
  const noteKaro = parseDropInput('Note karo doctor room 204', FIXED_NOW);
  assert.equal(noteKaro.drafts.length, 1);
  assert.equal(noteKaro.drafts[0]?.kind, 'note');

  const figurative = parseDropInput('Hazaar baar bola door band rakho', FIXED_NOW);
  assert.equal(figurative.drafts.length, 1);
  assert.equal(figurative.drafts[0]?.kind, 'note');

  const pastAnecdote = parseDropInput('Kal movie bahut acchi thi', FIXED_NOW);
  assert.equal(pastAnecdote.drafts.length, 1);
  assert.equal(pastAnecdote.drafts[0]?.kind, 'note');
});

test('NV-P21: AI-FALLBACK-01 reparses complex Hinglish partial-reimbursement sentences into Spend + owed_to_me IOU with minimal fixed prompt', async () => {
  const reportedSentence =
    'Maine chai ke 500 rupaye diye, usme se 250 Pratham ke paas se lene hain';
  let capturedModel = '';
  let capturedSystemPrompt = '';
  let capturedInput = '';
  let capturedMime = '';
  let callCount = 0;

  assert.ok(
    COMPLEX_REPARSE_SYSTEM_INSTRUCTION.length <= 420,
    `Expected minimal fixed system prompt, got ${COMPLEX_REPARSE_SYSTEM_INSTRUCTION.length} chars`
  );

  const mockSuccess = async (params: {
    model: string;
    system_instruction: string;
    input: string;
    response_format: { mime_type: string };
  }) => {
    callCount += 1;
    capturedModel = params.model;
    capturedSystemPrompt = params.system_instruction;
    capturedInput = params.input;
    capturedMime = params.response_format.mime_type;
    return {
      output_text: JSON.stringify({
        amount: 500,
        title: 'chai',
        category: 'Food & Dining',
        owedByPerson: 'Pratham',
        owedAmount: 250,
      }),
    };
  };

  const res = await reparseComplexClauseWithAi(
    reportedSentence,
    { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
    FIXED_NOW,
    { createInteraction: mockSuccess }
  );

  assert.equal(callCount, 1);
  assert.equal(capturedModel, GEMINI_FAST_MODEL);
  assert.equal(capturedSystemPrompt, COMPLEX_REPARSE_SYSTEM_INSTRUCTION);
  assert.equal(capturedInput, reportedSentence);
  assert.equal(capturedMime, 'application/json');
  assert.equal(res.usedAi, true);
  assert.equal(res.result.drafts.length, 2);

  const [spend, iou] = res.result.drafts;
  assert.equal(spend?.kind, 'spend');
  if (spend?.kind === 'spend') {
    assert.equal(spend.amount, 500);
    assert.equal(spend.title, 'Chai');
    assert.equal(spend.category, 'Food & Dining');
    assert.equal(spend.direction, 'expense');
    assert.equal(spend.currency, 'INR');
  }

  assert.equal(iou?.kind, 'iou');
  if (iou?.kind === 'iou') {
    assert.equal(iou.person, 'Pratham');
    assert.equal(iou.direction, 'owed_to_me');
    assert.equal(iou.amount, 250);
    assert.match(iou.note, /Chai/i);
  }

  // Spoken comma-less variant also qualifies and splits cleanly
  const spokenNoComma =
    'Maine chai ke 500 rupaye diye usme se 250 Pratham ke paas se lene hain';
  const spokenRes = await reparseComplexClauseWithAi(
    spokenNoComma,
    { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
    FIXED_NOW,
    { createInteraction: mockSuccess }
  );
  assert.equal(spokenRes.usedAi, true);
  assert.equal(spokenRes.result.drafts.length, 2);
});

test('NV-P22: AI-FALLBACK-01 skips AI completely for non-financial Notes, missing keys, and locally resolved captures', async () => {
  let aiCalls = 0;
  const countingSpy = async () => {
    aiCalls += 1;
    return { output_text: JSON.stringify({ noMatch: true }) };
  };

  // Non-financial notes must fail the cheap money pre-check before touching AI
  for (const pureNote of [
    'Yaad rakhna gate code 4491',
    'Gate code 4491 #home',
    'Note karo doctor room 204',
    'Pin 500',
    'Wifi password hello123',
  ]) {
    assert.equal(hasLikelyMoneyContent(pureNote), false, pureNote);
    const r = await reparseComplexClauseWithAi(
      pureNote,
      { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
      FIXED_NOW,
      { createInteraction: countingSpy }
    );
    assert.equal(r.usedAi, false);
    assert.equal(r.result.drafts[0]?.kind, 'note');
  }

  // Sentences already handled cleanly by the offline parser must NOT invoke AI
  for (const offlineHandled of [
    'Paid 240 petrol via UPI',
    'Rohan se 400 udhaar hai dinner ka',
    'Split 1200 dinner with Aman, Riya',
    'Paid 500 rupaye Swiggy ko, Kal shaam 6 baje dentist jaana hai, Rohan se 400 udhaar hai dinner ka, Yaad rakhna gate code 4491',
  ]) {
    assert.equal(
      shouldAttemptComplexAiFallback(
        offlineHandled,
        parseDropInput(offlineHandled, FIXED_NOW),
        'AIzaSyDummyKeyForUnitTest1234'
      ),
      false,
      offlineHandled
    );
    const r = await reparseComplexClauseWithAi(
      offlineHandled,
      { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
      FIXED_NOW,
      { createInteraction: countingSpy }
    );
    assert.equal(r.usedAi, false);
  }

  // Missing Gemini key must make zero AI calls even on financial fallback sentences
  const noKeyRes = await reparseComplexClauseWithAi(
    'Maine chai ke 500 rupaye diye, usme se 250 Pratham ke paas se lene hain',
    { geminiApiKey: '', currency: 'INR' },
    FIXED_NOW,
    { createInteraction: countingSpy }
  );
  assert.equal(noKeyRes.usedAi, false);
  assert.equal(aiCalls, 0);
});

test('NV-P23: AI-FALLBACK-01 falls back silently to offline Note/result on noMatch, malformed JSON, error, or timeout', async () => {
  const noteFallbackSentence = 'Remember that paid 500 for chai Pratham share 250';
  const expectedOffline = parseDropInput(noteFallbackSentence, FIXED_NOW);
  assert.equal(expectedOffline.drafts[0]?.kind, 'note');

  const noMatchRes = await reparseComplexClauseWithAi(
    noteFallbackSentence,
    { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
    FIXED_NOW,
    { createInteraction: async () => ({ output_text: JSON.stringify({ noMatch: true }) }) }
  );
  assert.equal(noMatchRes.usedAi, false);
  assert.equal(noMatchRes.result.drafts[0]?.kind, 'note');

  const badJsonRes = await reparseComplexClauseWithAi(
    noteFallbackSentence,
    { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
    FIXED_NOW,
    { createInteraction: async () => ({ output_text: '{not valid json' }) }
  );
  assert.equal(badJsonRes.usedAi, false);
  assert.equal(badJsonRes.result.drafts[0]?.kind, 'note');

  const apiErrRes = await reparseComplexClauseWithAi(
    noteFallbackSentence,
    { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
    FIXED_NOW,
    {
      createInteraction: async () => {
        throw new Error('HTTP 429 quota exceeded');
      },
    }
  );
  assert.equal(apiErrRes.usedAi, false);
  assert.equal(apiErrRes.result.drafts[0]?.kind, 'note');

  const timeoutRes = await reparseComplexClauseWithAi(
    noteFallbackSentence,
    { geminiApiKey: 'AIzaSyDummyKeyForUnitTest1234', currency: 'INR' },
    FIXED_NOW,
    {
      timeoutMs: 25,
      createInteraction: (_params, opts) =>
        new Promise((_, reject) => {
          opts.signal.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    }
  );
  assert.equal(timeoutRes.usedAi, false);
  assert.equal(timeoutRes.result.drafts[0]?.kind, 'note');
});
