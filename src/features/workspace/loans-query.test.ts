import { describe, expect, it } from "vitest";
import { createStaffLoansQuery, filterLoansForBorrower } from "./loans-query";

describe("staff loan filters", () => {
  it("requests open loans for the selected borrower", () => {
    expect(createStaffLoansQuery(" U001 ")).toEqual({
      page: 1,
      pageSize: 100,
      borrowerId: "U001",
      open: true,
    });
  });

  it("keeps all loan statuses unless a borrower filter is active", () => {
    const loans = [
      { id: "active", status: "ACTIVE" },
      { id: "returned", status: "RETURNED" },
    ];

    expect(filterLoansForBorrower(loans, "")).toEqual(loans);
    expect(filterLoansForBorrower(loans, "U001")).toEqual([loans[0]]);
  });
});
