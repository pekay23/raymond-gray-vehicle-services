import { test, expect } from "bun:test";
import { createBookingEntitlement, bookingIdFromEntitlement } from "../src/lib/booking-entitlement";
test("private opaque code derives only its stable id",async()=>{
  const a=await createBookingEntitlement(),b=await createBookingEntitlement();
  expect(a.trackingToken).toHaveLength(43);
  expect(a.bookingId).toBe(await bookingIdFromEntitlement(a.trackingToken));
  expect(a.bookingId).not.toBe(b.bookingId);
  expect(await bookingIdFromEntitlement(a.bookingId)).toBeNull();
  expect(await bookingIdFromEntitlement(a.trackingToken+"=")).toBeNull();
});
