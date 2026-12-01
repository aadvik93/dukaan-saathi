export type TransactionType = "credit" | "payment";

export interface Customer {
  id: string;
  owner_id?: string;
  name: string;
  phone: string;
  created_at: string;
  balance: number;
}

export interface LedgerTransaction {
  id: string;
  owner_id?: string;
  customer_id: string;
  type: TransactionType;
  amount: number;
  note: string;
  created_at: string;
  customer?: Pick<Customer, "id" | "name" | "phone">;
}
