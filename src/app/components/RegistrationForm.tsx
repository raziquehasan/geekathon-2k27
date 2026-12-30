"use client";

import { useEffect, useRef, useState, type HTMLInputTypeAttribute } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { ArrowRight, CircleCheck, Copy, LoaderCircle } from "lucide-react";
import type { EventSlug } from "@/lib/events";
import { registrationOptions, semestersForCourse } from "@/lib/registration-options";
import { participantSchema, type ParticipantInput } from "@/lib/validation";

type Mode = "individual" | "create-team" | "join-team";
type FormValues = Omit<ParticipantInput, "semester"> & { semester: ParticipantInput["semester"] | ""; teamName?: string; teamCode?: string };
type Confirmation = { registrationId: string; teamCode?: string };

const fields: { name: keyof ParticipantInput; label: string; type?: HTMLInputTypeAttribute; autoComplete?: string; options?: readonly string[] }[] = [
  { name: "fullName", label: "Full name", autoComplete: "name" },
  { name: "email", label: "Email address", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel" },
  { name: "college", label: "College name", autoComplete: "organization" },
  { name: "course", label: "Course", options: registrationOptions.course },
  { name: "branch", label: "Branch", options: registrationOptions.branch },
  { name: "batch", label: "Batch", options: registrationOptions.batch },
  { name: "semester", label: "Semester" },
  { name: "rollNumber", label: "Roll number or registration number" },
];

function RegistrationConfirmation({ confirmation, mode }: { confirmation: Confirmation; mode: Mode }) {
  const title = useRef<HTMLHeadingElement>(null);
  const code = useRef<HTMLInputElement>(null);

  useEffect(() => { title.current?.focus(); }, []);

  async function copyTeamCode() {
    if (!confirmation.teamCode) return;

    try {
      await navigator.clipboard.writeText(confirmation.teamCode);
      toast.success("Team code copied");
    } catch {
      code.current?.focus();
      code.current?.select();
      toast.info("Select Copy to save the highlighted team code.");
    }
  }

  return (
    <div className="registration-confirmation">
      <CircleCheck size={42} aria-hidden="true" />
      <h3 ref={title} tabIndex={-1}>{mode === "create-team" ? "Team created and registration confirmed" : "Registration confirmed"}</h3>
      <p>Save your registration ID for reference.</p>
      <dl className="confirmation-id"><dt>Registration ID</dt><dd>{confirmation.registrationId}</dd></dl>
      {mode === "create-team" && confirmation.teamCode && (
        <div className="confirm-team">
          <label htmlFor="confirmed-team-code">Team code</label>
          <div className="copy-row">
            <input ref={code} id="confirmed-team-code" readOnly value={confirmation.teamCode} />
            <button className="button button-quiet" type="button" onClick={copyTeamCode}><Copy size={16} aria-hidden="true" /> Copy team code</button>
          </div>
          <p>Share this code with teammates so they can choose Join a Team on the Agentic AI event page.</p>
        </div>
      )}
      <Link className="text-link" href="/register">Explore other competitions <ArrowRight size={16} /></Link>
    </div>
  );
}

export default function RegistrationForm({ event }: { event: EventSlug }) {
  const [mode, setMode] = useState<Mode>(event === "agentic-ai" ? "create-team" : "individual");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { control, register, handleSubmit, getValues, setValue, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<FormValues>();
  const course = useWatch({ control, name: "course" });

  function updateSemester(course: string) {
    if (!semestersForCourse(course).includes(getValues("semester"))) setValue("semester", "");
    clearErrors("semester");
  }

  async function submit({ teamName, teamCode, ...participant }: FormValues) {
    clearErrors("root");
    const validated = participantSchema.safeParse(participant);

    if (!validated.success) {
      for (const issue of validated.error.issues) {
        const field = issue.path[0];
        if (fields.some(({ name }) => name === field)) {
          setError(field as keyof ParticipantInput, { message: issue.message }, { shouldFocus: true });
        } else {
          setError("root", { message: "Check your participant information and try again." });
        }
      }
      return;
    }

    const body = mode === "individual" ? { ...validated.data, event } : mode === "create-team"
      ? { ...validated.data, teamName: teamName?.trim() }
      : { ...validated.data, teamCode: teamCode?.trim() };

    try {
      const response = await fetch(`/api/registration/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();

      if (!response.ok || !result.success || !result.data?.registrationId) {
        setError("root", { message: result.message || "Registration could not be completed. Please try again." });
        return;
      }

      setConfirmation(result.data);
      toast.success("Registration confirmed");
    } catch {
      setError("root", { message: "The registration service could not be reached. Please try again." });
    }
  }

  if (confirmation) return <RegistrationConfirmation confirmation={confirmation} mode={mode} />;

  return (
    <>
      {event === "agentic-ai" && (
        <div className="registration-choice" aria-label="Choose a registration option" role="group">
          {(["create-team", "join-team"] as const).map((option) => (
            <button key={option} className="button" type="button" aria-pressed={mode === option} disabled={isSubmitting}
              onClick={() => { setMode(option); clearErrors("root"); clearErrors(["teamCode", "teamName"]); }}>
              {option === "create-team" ? "Create a Team" : "Join a Team"}
            </button>
          ))}
        </div>
      )}
      {mode === "create-team" && <p className="muted-text">Start a team as the leader. You can enter solo or invite up to five teammates after registering.</p>}
      {mode === "join-team" && <p className="muted-text">Enter the team code shared by your team leader.</p>}
      <form className="registration-form" onSubmit={handleSubmit(submit)} noValidate>
        <fieldset disabled={isSubmitting}>
          <legend className="sr-only">Participant information</legend>
          {mode === "create-team" && (
            <div className="form-field form-wide">
              <label htmlFor="teamName">Team name</label>
              <input id="teamName" maxLength={60} required aria-invalid={Boolean(errors.teamName)} aria-describedby={errors.teamName ? "teamName-error" : undefined}
                {...register("teamName", { required: "Enter a team name.", validate: (value) => value?.trim().length ? true : "Enter a team name." })} />
              {errors.teamName && <p className="field-error" id="teamName-error">{errors.teamName.message}</p>}
            </div>
          )}
          {mode === "join-team" && (
            <div className="form-field form-wide">
              <label htmlFor="teamCode">Team code</label>
              <input id="teamCode" autoComplete="off" autoCapitalize="characters" spellCheck={false} required aria-invalid={Boolean(errors.teamCode)}
                aria-describedby={errors.teamCode ? "teamCode-error" : undefined}
                {...register("teamCode", { required: "Enter your team code.", validate: (value) => value?.trim().length ? true : "Enter your team code." })} />
              {errors.teamCode && <p className="field-error" id="teamCode-error">{errors.teamCode.message}</p>}
            </div>
          )}
          {fields.map(({ name, label, type, autoComplete, options: fieldOptions }) => {
            const options = name === "semester" ? semestersForCourse(course) : fieldOptions;
            const chooseCourseFirst = name === "semester" && !course;
            const prompt = `Select your ${label.toLowerCase()}`;
            const describedBy = [name === "batch" && "batch-hint", errors[name] && `${name}-error`].filter(Boolean).join(" ");
            const attributes = {
              id: name,
              required: true,
              "aria-invalid": Boolean(errors[name]),
              "aria-describedby": describedBy || undefined,
              ...register(name, {
                required: options ? `${prompt}.` : `Enter your ${label.toLowerCase()}.`,
                onChange: name === "course" ? (event) => updateSemester(event.target.value) : undefined,
              }),
            };

            return (
              <div key={name} className="form-field">
                <label htmlFor={name}>{label}</label>
                {options ? (
                  <select {...attributes} defaultValue="" disabled={chooseCourseFirst}>
                    <option value="" disabled>{chooseCourseFirst ? "Select your course first" : prompt}</option>
                    {options.map((option) => <option key={option} value={option}>{name === "semester" ? `Semester ${option}` : option}</option>)}
                  </select>
                ) : <input {...attributes} type={type ?? "text"} autoComplete={autoComplete} />}
                {name === "batch" && <p className="field-hint" id="batch-hint">Your admission year.</p>}
                {errors[name] && <p className="field-error" id={`${name}-error`}>{errors[name].message}</p>}
              </div>
            );
          })}
        </fieldset>
        <p className="muted-text">All fields are required.</p>
        {errors.root?.message && <p className="form-error" role="alert">{errors.root.message}</p>}
        <button type="submit" className="button" disabled={isSubmitting}>
          {isSubmitting ? <><LoaderCircle className="spinner" size={18} aria-hidden="true" /> Submitting…</> : <>{mode === "create-team" ? "Create team and register" : mode === "join-team" ? "Join team and register" : "Submit registration"} <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
      </form>
    </>
  );
}
