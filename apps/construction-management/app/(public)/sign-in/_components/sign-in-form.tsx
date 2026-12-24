"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@repo/ui/components/button";

import { AuthDivider } from "@/components/auth/auth-divider";
import { AuthHeading } from "@/components/auth/auth-heading";
import { MobileOtpFlow } from "@/app/(public)/_components/mobile-otp-flow";
import { PasswordSignInForm } from "./password-sign-in-form";

/**
 * An email or a mobile, and a password (ADR CM-0079). With `mobileOtp` (SMS
 * on) a texted code can be used instead (ADR CM-0002).
 */
export function SignInForm({
  redirectUrl,
  mobileOtp = false,
}: {
  redirectUrl: string | null;
  mobileOtp?: boolean;
}) {
  const [withCode, setWithCode] = useState(false);
  return (
    <>
      <AuthHeading
        title="Sign in"
        description={
          withCode
            ? "With a code we text to your mobile number."
            : "With your email or mobile number, and your password."
        }
      />
      {withCode ? (
        <MobileOtpFlow mode="sign-in" redirectUrl={redirectUrl} />
      ) : (
        <PasswordSignInForm redirectUrl={redirectUrl} />
      )}
      {mobileOtp && (
        <>
          <AuthDivider />
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full"
            onClick={() => {
              setWithCode((value) => !value);
            }}
          >
            {withCode ? "Use my password instead" : "Text me a code instead"}
          </Button>
        </>
      )}
      <p className="text-muted-foreground text-center text-sm font-light">
        New here?{" "}
        <Link
          href="/sign-up"
          className="text-primary underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </>
  );
}
