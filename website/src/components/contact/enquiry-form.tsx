"use client";

import { ArrowRight, CircleCheck } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { enquiryCategories, enquiryLimits, type EnquiryCategoryValue, type EnquiryFieldErrors } from "@shared/enquiries";
import { Button, TextLink } from "@/components/ui/actions";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/fields";
import { trackGaEvent } from "@/lib/analytics";

type Outcome = { kind: "success"; reference: string } | { kind: "error"; message: string; fields?: EnquiryFieldErrors };
const unavailable = "We couldn’t save your enquiry. Please try again.";

export function EnquiryForm({ category, sourcePage, defaultSubject = "" }: {
  category: EnquiryCategoryValue;
  sourcePage: string;
  defaultSubject?: string;
}) {
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const locked = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  const attempt = useRef<{ body: string; key: string } | null>(null);

  useEffect(() => {
    if (outcome) feedback.current?.focus();
  }, [outcome]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setOutcome(undefined);

    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = {
      fullName: fields.get("fullName"),
      organisation: fields.get("organisation"),
      email: fields.get("email"),
      mobile: fields.get("mobile"),
      category: fields.get("category"),
      subject: fields.get("subject"),
      message: fields.get("message"),
      website: fields.get("website"),
      privacyAcknowledged: fields.get("privacyAcknowledged") === "on",
      sourcePage,
    };
    const body = JSON.stringify(payload);

    try {
      if (attempt.current?.body !== body) attempt.current = { body, key: crypto.randomUUID() };
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, submissionKey: attempt.current.key }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true && typeof result.data?.reference === "string") {
        form.reset();
        attempt.current = null;
        trackGaEvent("generateLead", "generate_lead", { category });
        setOutcome({ kind: "success", reference: result.data.reference });
      } else {
        setOutcome({
          kind: "error",
          message: typeof result.error?.message === "string" ? result.error.message : unavailable,
          fields: result.error?.fields,
        });
      }
    } catch {
      setOutcome({ kind: "error", message: unavailable });
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  const errors = outcome?.kind === "error" ? outcome.fields : undefined;

  return (
    <form className="enquiry-form" action="/api/enquiries" method="post" onSubmit={submit} noValidate aria-busy={pending} aria-label="Business enquiry">
      {outcome && (
        <div ref={feedback} tabIndex={-1} role={outcome.kind === "success" ? "status" : "alert"} className={`enquiry-feedback enquiry-feedback-${outcome.kind}`}>
          {outcome.kind === "success" ? (
            <>
              <strong><CircleCheck size={21} aria-hidden /> Enquiry received</strong>
              <p>Your reference is <b>{outcome.reference}</b>. Keep it for any follow-up.</p>
            </>
          ) : <p>{outcome.message}</p>}
        </div>
      )}
      <fieldset disabled={pending}>
        <div className="enquiry-fields">
          <Input name="fullName" label="Full name" autoComplete="name" maxLength={enquiryLimits.fullName} required error={errors?.fullName} />
          <Input name="organisation" label="Organisation name (optional)" autoComplete="organization" maxLength={enquiryLimits.organisation} error={errors?.organisation} />
          <Input name="email" label="Email address" type="email" autoComplete="email" maxLength={enquiryLimits.email} required error={errors?.email} />
          <Input name="mobile" label="Mobile number" type="tel" autoComplete="tel" maxLength={enquiryLimits.mobile} required error={errors?.mobile} />
          <Select name="category" label="Enquiry type" defaultValue={category} required error={errors?.category}>
            {enquiryCategories.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Input name="subject" label="Subject" maxLength={enquiryLimits.subject} defaultValue={defaultSubject} required error={errors?.subject} />
          <div className="enquiry-message">
            <Textarea name="message" label="Message" rows={5} maxLength={enquiryLimits.message} required error={errors?.message} />
          </div>
        </div>
        <div hidden><input name="website" autoComplete="off" tabIndex={-1} aria-hidden /></div>
        <div className="enquiry-privacy">
          <Checkbox name="privacyAcknowledged" label="I acknowledge the Privacy Policy." required error={errors?.privacyAcknowledged} aria-describedby="enquiry-policy-link" />
          <TextLink id="enquiry-policy-link" href="/privacy-policy" target="_blank" rel="noopener">Read the Privacy Policy (opens in a new tab)</TextLink>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Submitting…" : "Send Enquiry"} <ArrowRight size={17} aria-hidden />
        </Button>
      </fieldset>
    </form>
  );
}
