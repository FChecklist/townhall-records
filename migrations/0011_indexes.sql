-- Project P06 (Townhall), app 0.3.9, 13 Dec 2026. Indexes only: no table, column, trigger or row changes.
-- WRITTEN, NOT APPLIED. Applying it is a separate step that needs the owner's go (never run from CI or by the builder).
-- Why: the refund list is read by Razorpay payment id, the owner ledger and the super console read payments by time, and a privacy request is looked up by event and subject.
CREATE INDEX IF NOT EXISTS payment_refund_rzp_payment ON payment_refund(rzp_payment_id);
CREATE INDEX IF NOT EXISTS payments_at ON payments(at_ms);
CREATE INDEX IF NOT EXISTS privacy_requests_event_subject ON privacy_requests(event_id, subject_ref);
