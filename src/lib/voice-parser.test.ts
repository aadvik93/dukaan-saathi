import { describe, expect, it } from "vitest";
import { parseVoiceCommand } from "./voice-parser";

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
