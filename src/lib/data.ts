import { supabase } from "./supabase";
import type { Customer, LedgerTransaction, TransactionType } from "../types";

interface DemoStore {
  customers: Customer[];
  transactions: LedgerTransaction[];
}

const demoKey = "dukaan-saathi-demo-v1";

function seedDemo(): DemoStore {
  const now = new Date();
  const today = now.toISOString();
  const rameshId = "demo-customer-ramesh";
  const sunitaId = "demo-customer-sunita";
  const customers: Customer[] = [
    { id: rameshId, name: "Ramesh Kumar", phone: "", created_at: today, balance: 650 },
    { id: sunitaId, name: "Sunita Devi", phone: "", created_at: today, balance: 1200 },
  ];
  return {
    customers,
    transactions: [
      { id: "demo-tx-1", customer_id: rameshId, type: "credit", amount: 800, note: "Demo entry", created_at: today },
      { id: "demo-tx-2", customer_id: rameshId, type: "payment", amount: 150, note: "Demo payment", created_at: today },
      { id: "demo-tx-3", customer_id: sunitaId, type: "credit", amount: 1200, note: "Demo entry", created_at: today },
    ],
  };
}

function readDemo(): DemoStore {
  const stored = localStorage.getItem(demoKey);
  if (!stored) {
    const seeded = seedDemo();
    localStorage.setItem(demoKey, JSON.stringify(seeded));
    return seeded;
  }
  try {
    return JSON.parse(stored) as DemoStore;
  } catch {
    const seeded = seedDemo();
    localStorage.setItem(demoKey, JSON.stringify(seeded));
    return seeded;
  }
}

function writeDemo(store: DemoStore) {
  localStorage.setItem(demoKey, JSON.stringify(store));
}

function withBalances(store: DemoStore): { customers: Customer[]; transactions: LedgerTransaction[] } {
  const balances = new Map<string, number>();
  for (const tx of store.transactions) {
    const delta = tx.type === "credit" ? tx.amount : -tx.amount;
    balances.set(tx.customer_id, (balances.get(tx.customer_id) ?? 0) + delta);
  }
  const customerById = new Map(store.customers.map((customer) => [customer.id, customer]));
  const customers = store.customers.map((customer) => ({
    ...customer,
    balance: balances.get(customer.id) ?? 0,
  }));
  const transactions = store.transactions.map((tx) => ({
    ...tx,
    customer: customerById.get(tx.customer_id),
  }));
  return { customers, transactions };
}

export async function loadLedger(demo: boolean) {
  if (demo) return withBalances(readDemo());
  if (!supabase) throw new Error("Supabase is not configured. Add the project URL and anon key to your environment.");

  const [customersResult, transactionsResult] = await Promise.all([
    supabase.from("customers").select("id, owner_id, name, phone, created_at").order("name"),
    supabase.from("transactions").select("id, owner_id, customer_id, type, amount, note, created_at").order("created_at", { ascending: false }),
  ]);
  if (customersResult.error) throw customersResult.error;
  if (transactionsResult.error) throw transactionsResult.error;

  const customers = (customersResult.data ?? []).map((customer) => ({
    ...customer,
    phone: customer.phone ?? "",
    balance: 0,
  })) as Customer[];
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  const transactions = (transactionsResult.data ?? []).map((transaction) => {
    const customer = byId.get(transaction.customer_id);
    return {
      ...transaction,
      amount: Number(transaction.amount),
      note: transaction.note ?? "",
      customer: customer ? { id: customer.id, name: customer.name, phone: customer.phone } : undefined,
    };
  }) as LedgerTransaction[];

  for (const transaction of transactions) {
    const customer = byId.get(transaction.customer_id);
    if (customer) customer.balance += transaction.type === "credit" ? transaction.amount : -transaction.amount;
  }
  return { customers, transactions };
}

export async function saveCustomer(
  demo: boolean,
  input: { id?: string; name: string; phone: string },
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Customer name is required.");
  if (demo) {
    const store = readDemo();
    if (input.id) {
      const customer = store.customers.find((item) => item.id === input.id);
      if (customer) Object.assign(customer, { name, phone: input.phone.trim() });
    } else {
      store.customers.push({
        id: crypto.randomUUID(), name, phone: input.phone.trim(),
        created_at: new Date().toISOString(), balance: 0,
      });
    }
    writeDemo(store);
    return;
  }
  if (!supabase) throw new Error("Supabase is not configured.");
  const result = input.id
    ? await supabase.from("customers").update({ name, phone: input.phone.trim() }).eq("id", input.id)
    : await supabase.from("customers").insert({ name, phone: input.phone.trim() });
  if (result.error) throw result.error;
}

export async function recordTransaction(
  demo: boolean,
  input: { customerId: string; type: TransactionType; amount: number; note: string },
): Promise<void> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Enter an amount greater than zero.");
  if (demo) {
    const store = readDemo();
    store.transactions.unshift({
      id: crypto.randomUUID(), customer_id: input.customerId, type: input.type,
      amount: input.amount, note: input.note.trim(), created_at: new Date().toISOString(),
    });
    writeDemo(store);
    return;
  }
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.from("transactions").insert({
    customer_id: input.customerId,
    type: input.type,
    amount: input.amount,
    note: input.note.trim() || null,
  });
  if (error) throw error;
}

export async function updateShopName(name: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!data.user) throw new Error("Please sign in again before changing your shop name.");
  const { error } = await supabase.from("profiles").update({ shop_name: name.trim() }).eq("id", data.user.id);
  if (error) throw error;
}

export function clearDemoStore() {
  localStorage.removeItem(demoKey);
}
