import type { Customer, TransactionType } from "../types";

export interface ParsedCommand {
  name: string;
  amount: number;
  type: TransactionType;
}

const numberWords: Record<string, number> = {
  ek: 1, one: 1, do: 2, dono: 2, teen: 3, tin: 3, char: 4, chaar: 4,
  paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, pandrah: 15, bees: 20, pachas: 50, sau: 100,
  hazaar: 1000, hajar: 1000, hazar: 1000, dedh: 150, dhai: 250,
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, सात: 7, आठ: 8,
  नौ: 9, दस: 10, ग्यारह: 11, बारह: 12, पंद्रह: 15, बीस: 20, पचास: 50,
  सौ: 100, हज़ार: 1000, हजार: 1000, डेढ़: 150, ढाई: 250,
};

function parseAmount(text: string): number | undefined {
  const asciiDigits = text.replace(/[०-९]/g, (digit) => String("०१२३४५६७८९".indexOf(digit)));
  const numeric = asciiDigits.match(/(?:₹|rs\.?\s*)?([\d,]+(?:\.\d{1,2})?)/i);
  if (numeric) return Number(numeric[1].replaceAll(",", ""));

  const words = text.toLowerCase().replace(/[.,!?।]/g, " ").split(/\s+/);
  let total = 0;
  let group = 0;
  for (const word of words) {
    if (/^(rupaye|rupya|rupees|rs|रुपये|रुपया|रुपए)$/.test(word)) break;
    const value = numberWords[word];
    if (!value) continue;
    if (value >= 1000) {
      total += (group || 1) * value;
      group = 0;
    } else if (value === 100) {
      group = (group || 1) * value;
    } else {
      group += value;
    }
  }
  const amount = total + group;
  return amount > 0 ? amount : undefined;
}

export function normalizeName(value: string): string {
  return value
    .normalize("NFKD")
    .toLocaleLowerCase("hi")
    .replace(/[़ًٌٍَُِّْٰ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

export function parseVoiceCommand(text: string): ParsedCommand | null {
  const amount = parseAmount(text);
  if (!amount) return null;

  const isPayment = /(wapas|jama|chuk|mile|diye|भुगतान|वापस|जमा|चुक|मिले|दिए|लौट)/i.test(text);
  const type: TransactionType = isPayment ? "payment" : "credit";
  const match = text.match(/^\s*(.+?)\s+(?:ko|ne|se|को|ने|से)(?:\s|$)/i);
  if (!match) return null;
  const name = match[1]
    .replace(/(?:ne|ko|se|ने|को|से)\s*$/i, "")
    .replace(/^(?:aaj|आज)\s*/i, "")
    .trim();
  if (!name || name.length > 80) return null;
  return { name, amount, type };
}

export function findCustomer(name: string, customers: Customer[]): Customer | undefined {
  const key = normalizeName(name);
  if (!key) return undefined;

  const exact = customers.find((customer) => normalizeName(customer.name) === key);
  if (exact) return exact;

  const nameWords = name
    .normalize("NFKD")
    .toLocaleLowerCase("hi")
    .replace(/[़ًٌٍَُِّْٰ]/g, "")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
  if (nameWords.length !== 1) return undefined;

  const firstName = normalizeName(nameWords[0]);
  return customers.find((customer) => {
    const existingWords = customer.name
      .normalize("NFKD")
      .toLocaleLowerCase("hi")
      .replace(/[़ًٌٍَُِّْٰ]/g, "")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
    const existingFirstName = existingWords[0];
    return existingFirstName !== undefined && normalizeName(existingFirstName) === firstName;
  });
}
