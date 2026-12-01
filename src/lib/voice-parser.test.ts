import { describe, expect, it } from "vitest";
import { findCustomer, parseVoiceCommand } from "./voice-parser";
import type { Customer } from "../types";

describe("parseVoiceCommand", () => {
  it("parses Hindi and Hinglish credit commands", () => {
    expect(parseVoiceCommand("Ramesh ko 200 rupaye udhaar diya")).toEqual({
      name: "Ramesh", amount: 200, type: "credit",
    });
    expect(parseVoiceCommand("रमेश को 200 रुपये उधार दिया")).toEqual({
      name: "रमेश", amount: 200, type: "credit",
    });
  });

  it("recognizes payments and Hindi number words", () => {
    expect(parseVoiceCommand("Suresh ne paanch sau rupaye wapas kiye")).toEqual({
      name: "Suresh", amount: 500, type: "payment",
    });
  });

  it("accepts Devanagari numerals", () => {
    expect(parseVoiceCommand("रमेश को २०० रुपये उधार दिया")).toEqual({
      name: "रमेश", amount: 200, type: "credit",
    });
  });

  it("rejects incomplete commands", () => {
    expect(parseVoiceCommand("Ramesh ko udhaar diya")).toBeNull();
    expect(parseVoiceCommand("200 rupaye")).toBeNull();
  });
});

describe("findCustomer", () => {
  const customers = [
    { id: "1", name: "Ramesh Kumar", phone: "", created_at: "", balance: 0 },
    { id: "2", name: "Ram Lal", phone: "", created_at: "", balance: 0 },
  ] satisfies Customer[];

  it("matches a customer's full name or first name", () => {
    expect(findCustomer("Ramesh", customers)?.id).toBe("1");
    expect(findCustomer("Ramesh Kumar", customers)?.id).toBe("1");
  });

  it("does not match partial names across different customer names", () => {
    expect(findCustomer("Ram", customers)?.id).toBe("2");
  });
});
