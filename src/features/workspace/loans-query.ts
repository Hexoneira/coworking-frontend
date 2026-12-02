export function createStaffLoansQuery(borrowerId: string): {
  page: number;
  pageSize: number;
  borrowerId?: string;
  open?: boolean;
} {
  const normalizedBorrowerId = borrowerId.trim();

  return {
    page: 1,
    pageSize: 100,
    ...(normalizedBorrowerId
      ? { borrowerId: normalizedBorrowerId, open: true }
      : {}),
  };
}

export function filterLoansForBorrower<T extends { status: string }>(
  loans: readonly T[],
  borrowerId: string,
): T[] {
  return borrowerId.trim()
    ? loans.filter((loan) => loan.status === "ACTIVE")
    : [...loans];
}
