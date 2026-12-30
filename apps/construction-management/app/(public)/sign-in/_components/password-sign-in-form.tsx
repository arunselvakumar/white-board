"use client";

import {
  navigateInApp,
  useCompanyEmailSignIn,
  useCompanyEmailSignUp,
  useCompanyMobilePasswordSignIn,
} from "@repo/auth/construction/react";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { authErrorMessage } from "@/lib/auth-errors";
import { continuePath } from "@/lib/safe-redirect";

import { CodeForm } from "@/components/auth/code-form";
import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { PasswordField } from "@/components/auth/password-field";
import {
  looksLikeMobile,
  signInIdentifier,
  signInIdentifierProblem,
} from "./sign-in-identifier";

const schema = z.object({
  identifier: z.string().superRefine((typed, ctx) => {
    const message = signInIdentifierProblem(typed);
    if (message != null) ctx.addIssue({ code: "custom", message });
  }),
  password: z.string().min(1, "Enter your password"),
});

type Values = z.infer<typeof schema>;

/**
 * One field for the email or the mobile, and the password (ADR CM-0079). An
 * unverified email verifies here.
 */
export function PasswordSignInForm({
  redirectUrl,
}: {
  redirectUrl: string | null;
}) {
  const emailSignIn = useCompanyEmailSignIn();
  const mobileSignIn = useCompanyMobilePasswordSignIn();
  const verification = useCompanyEmailSignUp();
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: "", password: "" },
  });
  // A mobile gets no reset code: the Company admin sets a new password.
  const byMobile = looksLikeMobile(
    useWatch({ control: form.control, name: "identifier" }),
  );
  const [forgot, setForgot] = useState(false);
  const busy =
    form.formState.isSubmitting ||
    emailSignIn.fetchStatus === "fetching" ||
    mobileSignIn.fetchStatus === "fetching" ||
    verification.fetchStatus === "fetching";

  const onSubmit = async (values: Values) => {
    const identifier = signInIdentifier(values.identifier);
    if (identifier == null) return;
    // Each kind keeps its own error; the last attempt's may be the other's.
    emailSignIn.clearError();
    mobileSignIn.clearError();
    verification.clearError();
    const { password } = values;
    const { error } =
      identifier.kind === "email"
        ? await emailSignIn.signIn({ email: identifier.email, password })
        : await mobileSignIn.signIn({ mobile: identifier.mobile, password });
    if (error == null) {
      navigateInApp(continuePath(redirectUrl));
      return;
    }
    if (identifier.kind !== "email" || error.code !== "EMAIL_NOT_VERIFIED")
      return;
    emailSignIn.clearError();
    const sent = await verification.sendEmailCode(identifier.email);
    if (sent.error == null) setVerifyEmail(identifier.email);
  };

  const identifierError =
    form.formState.errors.identifier?.message ??
    authErrorMessage(emailSignIn.error, "email") ??
    authErrorMessage(mobileSignIn.error, "mobile");
  const passwordError = form.formState.errors.password?.message;

  if (verifyEmail != null) {
    return (
      <CodeForm
        sentTo={verifyEmail}
        submitLabel="Verify and sign in"
        busy={busy}
        serverError={
          authErrorMessage(verification.error, "code") ??
          authErrorMessage(verification.error, "global")
        }
        onSubmit={async (code) => {
          const result = await verification.verifyEmailCode({
            email: verifyEmail,
            code,
          });
          if (result.error == null) navigateInApp(continuePath(redirectUrl));
        }}
        onResend={async () => {
          const result = await verification.sendEmailCode(verifyEmail);
          return result.error == null;
        }}
        onChangeDestination={() => {
          setVerifyEmail(null);
        }}
        changeLabel="Use another email"
      />
    );
  }

  return (
    <form
      method="post"
      onSubmit={(event) => {
        void form.handleSubmit(onSubmit)(event);
      }}
      className="space-y-4"
      noValidate
    >
      <div className="space-y-1.5">
        <Label htmlFor="identifier" required>
          Email or mobile number
        </Label>
        <Input
          id="identifier"
          type="text"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Your email address or phone number"
          className="h-10"
          aria-required
          aria-invalid={identifierError != null}
          aria-describedby={
            identifierError == null ? undefined : "identifier-error"
          }
          {...form.register("identifier")}
        />
        <FieldError id="identifier-error" message={identifierError} />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password" required>
            Password
          </Label>
          {byMobile ? (
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-sm font-normal"
              aria-expanded={forgot}
              onClick={() => {
                setForgot((open) => !open);
              }}
            >
              Forgot password?
            </Button>
          ) : (
            <Link
              href="/forgot-password"
              className="text-primary text-sm underline-offset-4 hover:underline"
            >
              Forgot password?
            </Link>
          )}
        </div>
        <PasswordField
          id="password"
          autoComplete="current-password"
          placeholder="Your password"
          aria-required
          aria-invalid={passwordError != null}
          aria-describedby={
            passwordError == null ? undefined : "password-error"
          }
          {...form.register("password")}
        />
        <FieldError id="password-error" message={passwordError} />
        {byMobile && forgot && (
          <p
            role="status"
            className="bg-muted/50 text-muted-foreground rounded-lg px-3 py-2 text-sm"
          >
            Ask your Company admin to set a new password for you. You choose
            your own the next time you sign in.
          </p>
        )}
      </div>
      <FormAlert
        message={
          authErrorMessage(emailSignIn.error, "global") ??
          authErrorMessage(mobileSignIn.error, "global") ??
          authErrorMessage(verification.error, "global")
        }
      />
      <Button type="submit" disabled={busy} className="h-10 w-full">
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
