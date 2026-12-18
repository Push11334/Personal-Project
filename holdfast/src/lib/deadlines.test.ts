import { describe, expect, it } from "vitest";
import { addYears } from "./dates";
import { annualReleaseAnniversaries, computeDeadlines, openDeadlines, summarizeJob } from "./deadlines";
import type { Invoice, Job } from "./types";

function job(overrides: Partial<Job> = {}): Job {
  return {
    id: "j1",
    company_id: "c1",
    name: "Test job",
    payer_name: null,
    address: null,
    role: "gc",
    contract_value: 500000,
    holdback_percent: 10,
    contract_date: "2026-03-01",
    substantial_performance_date: null,
    completion_date: null,
    last_supply_date: null,
    holdback_received: 0,
    archived: false,
    notes: null,
    created_at: "2026-03-01T00:00:00Z",
    ...overrides,
  };
}

function inv(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "i1",
    job_id: "j1",
    company_id: "c1",
    number: "101",
    amount: 10000,
    invoice_date: "2026-11-02",
    paid_date: null,
    paid_amount: null,
    created_at: "2026-11-02T00:00:00Z",
    ...overrides,
  };
}

const find = (list: ReturnType<typeof computeDeadlines>, suffix: string) => list.find((d) => d.key.endsWith(suffix));

describe("dates", () => {
  it("handles Feb 29 anniversaries", () => {
    expect(addYears("2028-02-29", 1)).toBe("2029-02-28");
  });
});

describe("prompt payment, general contractor", () => {
  const list = computeDeadlines(job(), [inv()], "2026-11-05");

  it("owner pays within 28 days, less holdback", () => {
    const p = find(list, ":payment")!;
    expect(p.date).toBe("2026-11-30");
    expect(p.amount).toBe(9000);
    expect(p.status).toBe("upcoming");
  });

  it("owner's dispute window is 14 days and deficiency window 7", () => {
    expect(find(list, ":nonpayment")!.date).toBe("2026-11-16");
    expect(find(list, ":deficiency")!.date).toBe("2026-11-09");
  });

  it("notice to subs if unpaid is due by day 35", () => {
    expect(find(list, ":subnotice")!.date).toBe("2026-12-07");
  });

  it("is overdue once day 28 passes unpaid", () => {
    const later = computeDeadlines(job(), [inv()], "2026-12-05");
    expect(find(later, ":payment")!.status).toBe("overdue");
    expect(summarizeJob(job(), [inv()], "2026-12-05").overdue_amount).toBe(9000);
  });

  it("paying the invoice creates a pay-your-subs task 7 days later", () => {
    const paid = computeDeadlines(job(), [inv({ paid_date: "2026-11-20", paid_amount: 9000 })], "2026-11-21");
    expect(find(paid, ":payment")!.status).toBe("done");
    expect(find(paid, ":paysubs")!.date).toBe("2026-11-27");
    expect(find(paid, ":subnotice")).toBeUndefined();
  });
});

describe("prompt payment, subcontractor", () => {
  it("expects payment by day 35", () => {
    const list = computeDeadlines(job({ role: "sub" }), [inv()], "2026-11-05");
    const p = find(list, ":payment")!;
    expect(p.date).toBe("2026-12-07");
    expect(p.estimate).toBe(true);
    expect(find(list, ":nonpayment")).toBeUndefined();
  });
});

describe("annual holdback release", () => {
  it("starts at the first anniversary for 2026 contracts", () => {
    expect(annualReleaseAnniversaries(job({ contract_date: "2026-03-01" }), "2028-12-31")).toEqual([
      "2027-03-01",
      "2028-03-01",
    ]);
  });

  it("skips the first post-2026 anniversary for older contracts", () => {
    expect(annualReleaseAnniversaries(job({ contract_date: "2025-05-15" }), "2028-12-31")).toEqual([
      "2027-05-15",
      "2028-05-15",
    ]);
  });

  it("stops at completion", () => {
    expect(
      annualReleaseAnniversaries(job({ contract_date: "2026-03-01", completion_date: "2027-10-01" }), "2030-01-01"),
    ).toEqual(["2027-03-01"]);
  });

  it("owner pays GC by anniversary + 88 days, subs by + 102", () => {
    const gc = computeDeadlines(job(), [inv()], "2027-03-02");
    expect(gc.find((d) => d.key === "hb:annual:2027-03-01:pay")!.date).toBe("2027-05-28");
    expect(gc.find((d) => d.key === "hb:annual:2027-03-01:pay")!.amount).toBe(1000);
    const sub = computeDeadlines(job({ role: "sub" }), [inv()], "2027-03-02");
    expect(sub.find((d) => d.key === "hb:annual:2027-03-01:pay")!.date).toBe("2027-06-11");
  });

  it("marks the release done once the holdback is received", () => {
    const list = computeDeadlines(job({ holdback_received: 1000 }), [inv()], "2027-04-01");
    expect(list.find((d) => d.key === "hb:annual:2027-03-01:pay")!.status).toBe("done");
  });
});

describe("liens", () => {
  it("GC lien clock runs 60 days from substantial performance; perfection 90 days after that", () => {
    const list = computeDeadlines(
      job({ substantial_performance_date: "2026-10-01", completion_date: "2026-11-15" }),
      [inv({ invoice_date: "2026-09-01" })],
      "2026-10-05",
    );
    expect(find(list, ":preserve")!.date).toBe("2026-11-30");
    expect(find(list, ":perfect")!.date).toBe("2027-02-28");
  });

  it("sub lien clock uses last supply when it's earliest", () => {
    const list = computeDeadlines(
      job({ role: "sub", last_supply_date: "2026-09-10", completion_date: "2026-11-15" }),
      [inv({ invoice_date: "2026-09-01" })],
      "2026-09-12",
    );
    expect(find(list, ":preserve")!.date).toBe("2026-11-09");
  });

  it("no lien deadline is needed when nothing is owed", () => {
    const list = computeDeadlines(
      job({ contract_value: 10000, completion_date: "2026-10-01", holdback_received: 1000 }),
      [inv({ invoice_date: "2026-09-01", paid_date: "2026-09-20", paid_amount: 9000 })],
      "2026-10-05",
    );
    expect(find(list, ":preserve")!.status).toBe("done");
    expect(openDeadlines(list).filter((d) => d.kind === "lien")).toHaveLength(0);
  });
});

describe("new job with no invoices", () => {
  it("is not treated as paid off: the whole contract is still at stake for liens", () => {
    const j = job({ role: "sub", contract_value: 80000, last_supply_date: "2026-12-01" });
    const s = summarizeJob(j, [], "2026-12-05");
    expect(s.unbilled).toBe(80000);
    expect(s.paid).toBe(0);
    const lien = find(computeDeadlines(j, [], "2026-12-05"), ":preserve")!;
    expect(lien.status).toBe("upcoming");
    expect(lien.amount).toBe(80000);
  });
});

describe("summary", () => {
  it("adds unpaid invoices and holdback held", () => {
    const s = summarizeJob(
      job({ holdback_received: 500 }),
      [inv(), inv({ id: "i2", amount: 20000, paid_date: "2026-11-20", paid_amount: 18000 })],
      "2026-11-21",
    );
    expect(s.invoiced).toBe(30000);
    expect(s.holdback_total).toBe(3000);
    expect(s.holdback_held).toBe(2500);
    expect(s.unpaid_net).toBe(9000);
    expect(s.owed_to_you).toBe(11500);
    expect(s.paid).toBe(18500);
    expect(s.unbilled).toBe(470000);
  });

  it("counts a short payment as still owed", () => {
    const s = summarizeJob(job(), [inv({ paid_date: "2026-11-20", paid_amount: 8000 })], "2026-11-21");
    expect(s.unpaid_net).toBe(1000);
  });
});

describe("old contracts", () => {
  it("skips prompt payment for contracts before July 1, 2018", () => {
    const list = computeDeadlines(job({ contract_date: "2018-01-01" }), [inv()], "2026-11-05");
    expect(list.filter((d) => d.kind === "payment")).toHaveLength(0);
  });
});
