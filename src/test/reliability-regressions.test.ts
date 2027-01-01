import { describe, expect, it, beforeEach } from "vitest";
import { calculateLeaveByTime, getDatePartsInTimezone, getPrayerMethodId } from "@/lib/prayer-times";
import { escapeHtml } from "@/lib/html-text";
import { getSavedMosques, getSettings, recomputeMosqueDistancesFromHome, removeSavedMosque, saveMosque, saveSettings, setPrimaryMosque, toggleFavoriteMosque } from "@/lib/walking-history";

describe("MosqueSteps reliability regressions", () => {
  beforeEach(() => localStorage.clear());

  it("honors all calculation methods, including ID zero", () => {
    expect(getPrayerMethodId("Karachi")).toBe(1);
    expect(getPrayerMethodId("Jafari")).toBe(0);
    expect(getPrayerMethodId("MWL")).toBe(3);
    expect(getPrayerMethodId("unknown")).toBe(2);
    expect(getPrayerMethodId("constructor")).toBe(2);
    expect(getPrayerMethodId()).toBe(2);
  });

  it("extracts a city date across the international date line", () => {
    expect(getDatePartsInTimezone(new Date("2026-12-31T20:00:00Z"), "Asia/Makassar"))
      .toEqual({ dd: "01", mm: "01", yyyy: "2027" });
  });

  it("handles fractional walking duration and wrapping beyond midnight", () => {
    expect(calculateLeaveByTime("12:00", 10.5)).toBe("11:44");
    expect(calculateLeaveByTime("00:02", 1440)).toBe("23:57");
  });

  it("preserves zero-minute reminders for both types", () => {
    saveSettings({ notifyMinutesBefore: 0, notifyMinutesBeforePrayer: 0 });
    expect(getSettings()).toMatchObject({ notifyMinutesBefore: 0, notifyMinutesBeforePrayer: 0 });
    saveSettings({ notifyMinutesBefore: -1, notifyMinutesBeforePrayer: 999 });
    expect(getSettings()).toMatchObject({ notifyMinutesBefore: 0, notifyMinutesBeforePrayer: 120 });
  });

  it("computes saved mosque distances when home coordinates include zero", () => {
    saveSettings({ homeLat: 0, homeLng: 0 });
    saveMosque({ id: "a", name: "A", lat: 0, lng: 0.01, distanceKm: 99, isPrimary: true });
    expect(getSavedMosques()[0].distanceKm).toBeCloseTo(1.112, 2);
    saveSettings({ homeLat: 0, homeLng: 0.005 });
    recomputeMosqueDistancesFromHome();
    expect(getSettings().selectedMosqueDistance).toBeCloseTo(0.556, 2);
  });

  it("preserves favorite and primary state when the mosque is saved again", () => {
    const mosque = { id: "a", name: "A", lat: 10, lng: 10, distanceKm: 1 };
    saveMosque({ ...mosque, isPrimary: true });
    toggleFavoriteMosque("a");
    saveMosque({ ...mosque, isPrimary: false, name: "Updated" });
    expect(getSavedMosques()[0]).toMatchObject({ isPrimary: true, isFavorite: true, name: "Updated" });
    expect(getSettings().selectedMosqueName).toBe("Updated");
    setPrimaryMosque("missing");
    expect(getSavedMosques()[0].isPrimary).toBe(true);
  });

  it("clears deleted primary coordinates and per-prayer mosque assignments", () => {
    saveMosque({ id: "a", name: "A", lat: 10, lng: 10, distanceKm: 1, isPrimary: true });
    saveMosque({ id: "b", name: "B", lat: 11, lng: 11, distanceKm: 2 });
    saveSettings({ prayerMosques: { Fajr: "a", Isha: "b" } });
    removeSavedMosque("a");
    expect(getSettings()).toMatchObject({ selectedMosqueName: "My Mosque", prayerMosques: { Isha: "b" } });
    expect(getSettings().selectedMosqueLat).toBeUndefined();
    expect(getSettings().selectedMosqueLng).toBeUndefined();
    expect(getSavedMosques().map(m => m.id)).toEqual(["b"]);
  });

  it("renders external labels as text without altering multilingual content", () => {
    const text = 'مسجد <North> & "East"';
    const span = document.createElement("span");
    span.innerHTML = escapeHtml(text);
    expect(span.textContent).toBe(text);
    expect(span.children.length).toBe(0);
  });
});
