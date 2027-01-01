"use client";

import { useEffect, useRef, useState, type HTMLInputTypeAttribute } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { ArrowRight, CircleCheck, Copy, FilePenLine, LoaderCircle, Users } from "lucide-react";
import { events, eventSlugs, type EventSlug } from "@/lib/events";
import { generateRollNumber, registrationOptions, rollNumberPrefix, semestersForCourse } from "@/lib/registration-options";
import { unifiedRegistrationSchema } from "@/lib/validation";
import type { RegistrationConfirmation } from "@/lib/registration-data";
import { RegistrationStatus } from "./EventPresentation";

type ParticipantField = "fullName" | "email" | "phone" | "college" | "course" | "branch" | "batch" | "semester";
type FormValues = Record<ParticipantField, string> & {
  rollNumber: string;
  competitions: EventSlug[];
  teamName: string;
  teamCode: string;
};

const fields: { name: ParticipantField; label: string; type?: HTMLInputTypeAttribute; autoComplete?: string; options?: readonly string[] }[] = [
  { name: "fullName", label: "Full name", autoComplete: "name" },
  { name: "email", label: "Email address", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel" },
  { name: "college", label: "College name", autoComplete: "organization" },
  { name: "course", label: "Course", options: registrationOptions.course },
  { name: "branch", label: "Branch", options: registrationOptions.branch },
  { name: "batch", label: "Batch", options: registrationOptions.batch },
  { name: "semester", label: "Semester" },
];

function Confirmation({ result }: { result: RegistrationConfirmation }) {
  const title = useRef<HTMLHeadingElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const { team } = result;

  useEffect(() => { title.current?.focus(); }, []);

  async function copyTeamCode() {
    if (!team) return;
    try {
      await navigator.clipboard.writeText(team.teamCode);
      toast.success("Team code copied");
    } catch {
      code.current?.focus();
      code.current?.select();
      toast.info("Copy the highlighted team code.");
    }
  }

  return (
    <div className="registration-confirmation">
      <CircleCheck size={42} aria-hidden="true" />
      <h2 ref={title} tabIndex={-1}>Registration confirmed</h2>
      <p><strong>{result.fullName}</strong> · Roll number <strong>{result.rollNumber}</strong></p>
      {result.matchedExisting && <p>These competitions were added to your existing registration.</p>}
      <p>Save your registration IDs for reference.</p>
      <dl className="confirmation-list">
        {result.registrations.map(({ event, registrationId }) => (
          <div className="confirmation-id" key={event}><dt>{events[event].title}</dt><dd>{registrationId}</dd></div>
        ))}
      </dl>
      {team && (
        <div className="confirm-team">
          <p>{events["agentic-ai"].title} team <strong>{team.teamName}</strong></p>
          <label htmlFor="confirmed-team-code">Team code</label>
          <div className="copy-row">
            <input ref={code} id="confirmed-team-code" readOnly value={team.teamCode} />
            <button className="button button-quiet" type="button" onClick={copyTeamCode}><Copy size={16} aria-hidden="true" /> Copy team code</button>
          </div>
          <p>Share this code with teammates. They can select <strong>{events["agentic-ai"].title}</strong> and choose Join a Team on the registration form.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Link className="button button-quiet justify-self-start" href="/manage-registration">
          Manage Registration <FilePenLine size={16} aria-hidden="true" />
        </Link>
        {result.registrations.some(({ event }) => event === "agentic-ai") && (
          <Link className="button button-quiet" href="/find-a-team">
            Find a Team <Users size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default function RegistrationForm({ available, preselected }: {
  available: EventSlug[];
  preselected?: EventSlug;
}) {
  const [mode, setMode] = useState<"create-team" | "join-team">("create-team");
  const [confirmation, setConfirmation] = useState<RegistrationConfirmation | null>(null);
  const { control, register, handleSubmit, getValues, setValue, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<FormValues>({
    defaultValues: {
      course: "", branch: "", batch: "", semester: "", college: "", rollNumber: "",
      competitions: preselected && available.includes(preselected) ? [preselected] : [],
    },
  });
  const [course, college, branch, batch, rollNumber, competitions] = useWatch({
    control, name: ["course", "college", "branch", "batch", "rollNumber", "competitions"],
  });
  const prefix = rollNumberPrefix(branch, college);
  const preview = prefix !== null && batch && /^\d{2}$/.test(rollNumber) ? generateRollNumber(prefix, rollNumber, batch) : "";
  const agenticSelected = competitions?.includes("agentic-ai");
  const teamField = mode === "create-team" ? "teamName" : "teamCode";
  const rollNumberError = errors.rollNumber?.message;
  const rollNumberField = register("rollNumber", {
    onChange: (event) => {
      if (prefix !== null) setValue("rollNumber", event.target.value.replace(/[^0-9]/g, "").slice(0, 2));
      clearErrors("rollNumber");
    },
  });

  function clearRollNumber() {
    setValue("rollNumber", "");
    clearErrors("rollNumber");
  }

  function changeAcademicField(name: ParticipantField, value: string) {
    clearErrors(name);
    if (name === "course") {
      if (!semestersForCourse(value).includes(getValues("semester"))) setValue("semester", "");
      clearErrors("semester");
    }
    if (name === "branch" || (name === "college" && rollNumberPrefix(branch, value) !== prefix)) clearRollNumber();
  }

  async function submit({ rollNumber, teamName, teamCode, competitions, ...details }: FormValues) {
    clearErrors();
    const body = {
      ...details,
      competitions,
      rollNumberInput: prefix === null ? { mode: "manual", rollNumber } : { mode: "generated", studentNumber: rollNumber },
      agentic: competitions.includes("agentic-ai") ? mode === "create-team" ? { mode, teamName } : { mode, teamCode } : undefined,
    };
    const validation = unifiedRegistrationSchema.safeParse(body);
    if (!validation.success) {
      for (const [index, issue] of validation.error.issues.entries()) {
        const [section, field] = issue.path;
        const name = section === "rollNumberInput" ? "rollNumber" : section === "agentic" ? field : section;
        if (name === "rollNumber" || name === "competitions" || name === "teamName" || name === "teamCode" || fields.some((entry) => entry.name === name)) {
          setError(name as keyof FormValues, { message: issue.message }, { shouldFocus: index === 0 });
        } else {
          setError("root", { message: issue.message });
        }
      }
      return;
    }

    try {
      const response = await fetch("/api/registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.data?.registrations?.length) {
        setError("root", { message: result.message || "Registration could not be completed. Please try again." });
        return;
      }
      setConfirmation(result.data);
      toast.success("Registration confirmed");
    } catch {
      setError("root", { message: "The registration service could not be reached. Please try again." });
    }
  }

  if (confirmation) return <Confirmation result={confirmation} />;

  return (
    <form className="registration-form" onSubmit={handleSubmit(submit)} noValidate>
      <fieldset className="registration-competitions" disabled={isSubmitting} aria-describedby={errors.competitions ? "competitions-error" : undefined}>
        <legend>Competitions</legend>
        <p className="field-hint">Select at least one open competition.</p>
        {eventSlugs.map((event) => (
          <label className="competition-option" key={event}>
            <input type="checkbox" value={event} disabled={!available.includes(event)}
              {...register("competitions", { onChange: () => { clearErrors("competitions"); clearErrors("root"); } })} />
            <span className="competition-option-name">
              <strong>{events[event].title}</strong>
              <small>{events[event].subtitle}</small>
            </span>
            <RegistrationStatus open={available.includes(event)} />
          </label>
        ))}
        {errors.competitions && <p className="field-error" id="competitions-error">{errors.competitions.message}</p>}
      </fieldset>

      <fieldset disabled={isSubmitting}>
        <legend>Student information</legend>
        {fields.map(({ name, label, type, autoComplete, options: fieldOptions }) => {
          const options = name === "semester" ? semestersForCourse(course) : fieldOptions;
          const chooseCourseFirst = name === "semester" && !course;
          const describedBy = [name === "batch" && "batch-hint", errors[name] && `${name}-error`].filter(Boolean).join(" ");
          const attributes = {
            id: name,
            required: true,
            "aria-invalid": Boolean(errors[name]),
            "aria-describedby": describedBy || undefined,
            ...register(name, { onChange: (event) => changeAcademicField(name, event.target.value) }),
          };
          return (
            <div key={name} className="form-field">
              <label htmlFor={name}>{label}</label>
              {options ? (
                <select {...attributes} disabled={chooseCourseFirst}>
                  <option value="" disabled>{chooseCourseFirst ? "Select your course first" : `Select your ${label.toLowerCase()}`}</option>
                  {options.map((option) => <option key={option} value={option}>{name === "semester" ? `Semester ${option}` : option}</option>)}
                </select>
              ) : <input {...attributes} type={type ?? "text"} autoComplete={autoComplete} />}
              {name === "batch" && <p className="field-hint" id="batch-hint">Your admission year.</p>}
              {errors[name] && <p className="field-error" id={`${name}-error`}>{errors[name].message}</p>}
            </div>
          );
        })}

        <div className="form-field form-wide">
          <label htmlFor="rollNumber">{prefix !== null ? "Roll number (middle two digits)" : "Roll number"}</label>
          {prefix !== null ? (
            <div className="roll-number-group" aria-invalid={Boolean(rollNumberError)}>
              <span aria-label={`Branch prefix ${prefix}`}>{prefix}</span>
              <input id="rollNumber" type="text" inputMode="numeric" maxLength={2} pattern="[0-9]{2}" autoComplete="off"
                placeholder="00" required aria-invalid={Boolean(rollNumberError)} aria-describedby={rollNumberError ? "rollNumber-error rollNumber-preview" : "rollNumber-preview"}
                {...rollNumberField} />
              <span aria-label={batch ? `Batch suffix ${batch.slice(-2)}` : "Select your admission year"}>/{batch ? batch.slice(-2) : "YY"}</span>
            </div>
          ) : (
            <input id="rollNumber" type="text" maxLength={80} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              required disabled={!branch} placeholder={branch ? "Enter your complete official roll number" : "Select your branch first"}
              aria-invalid={Boolean(rollNumberError)} aria-describedby={rollNumberError ? "rollNumber-error" : undefined} {...rollNumberField} />
          )}
          {prefix !== null && <p className="field-hint" id="rollNumber-preview" aria-live="polite">{preview ? <>Complete roll number <strong>{preview}</strong></> : "Enter two digits and select your batch to see your complete roll number."}</p>}
          {rollNumberError && <p className="field-error" id="rollNumber-error">{rollNumberError}</p>}
        </div>
      </fieldset>

      {agenticSelected && (
        <fieldset className="registration-team" disabled={isSubmitting}>
          <legend>Team for {events["agentic-ai"].title}</legend>
          <div className="registration-choice form-wide" aria-label="Choose a team option" role="group">
            {(["create-team", "join-team"] as const).map((option) => (
              <button key={option} className="button" type="button" aria-pressed={mode === option}
                onClick={() => { setMode(option); clearErrors(["teamCode", "teamName"]); clearErrors("root"); }}>
                {option === "create-team" ? "Create a Team" : "Join a Team"}
              </button>
            ))}
          </div>
          <p className="muted-text form-wide">{mode === "create-team" ? "Register as team leader. Enter solo or share your team code with up to five teammates." : "Enter the team code shared by your team leader."}</p>
          <div className="form-field form-wide" key={teamField}>
            <label htmlFor={teamField}>{mode === "create-team" ? "Team name" : "Team code"}</label>
            <input id={teamField} required autoComplete="off" maxLength={mode === "create-team" ? 60 : 32}
              autoCapitalize={mode === "join-team" ? "characters" : undefined} spellCheck={mode !== "join-team"}
              aria-invalid={Boolean(errors[teamField])} aria-describedby={errors[teamField] ? `${teamField}-error` : undefined} {...register(teamField)} />
            {errors[teamField] && <p className="field-error" id={`${teamField}-error`}>{errors[teamField].message}</p>}
          </div>
        </fieldset>
      )}

      {errors.root?.message && <p className="form-error" role="alert">{errors.root.message}</p>}
      <button type="submit" className="button" disabled={isSubmitting || !available.length}>
        {isSubmitting ? <><LoaderCircle className="spinner" size={18} aria-hidden="true" /> Submitting…</> : <>Submit registration <ArrowRight size={17} aria-hidden="true" /></>}
      </button>
    </form>
  );
}
