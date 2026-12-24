# CM-0079 — One sign-in field for an email or a mobile, and every mobile is Indian

- Status: accepted (2026-12-24, the owner asked for it)
- Date: 2026-12-24
- Amends: [CM-0030](CM-0030-users-and-roles.md) §7 (Email and Mobile tabs), [CM-0002](CM-0002-company-workspace-and-mobile-otp.md) (mobiles of other countries), [CM-0022](CM-0022-sales-crm-product-decisions.md) §3 (an inquiry's mobile)
- Relates to: [CM-0009](CM-0009-email-sign-in-while-sms-is-off.md) (the SMS switch), [CM-0053](CM-0053-site-engineers-sign-in-with-mobile.md) (sign-in by mobile)

## Context

Sign in had an **Email** and a **Mobile** tab. Both asked for a password, and what was typed already says which one it is. The page opened on Email while SMS is off, so everyone who signs in with a mobile changed the tab first.

Mobiles of other countries were accepted wherever a mobile is asked for, and any digits that were not an Indian number were taken as one: `987654321`, a digit short, became `+987654321`. On Add Employee that was saved as the number the person signs in with. The customers are all in India.

## Decision

### 1. One field: Email or mobile number

- With an `@` it is an email. Anything else must be an Indian mobile: ten digits starting 6 to 9, with or without `+91`, `91` or `0` in front. The `@` is looked for first, so `9876543210@gmail.com` is an email.
- The page says what is wrong before it asks the server: a bad email, a mobile without its ten digits, or neither.
- **Forgot password?** opens Reset password, or, once a mobile is typed, says to ask the Company admin. Reset password says so too, for someone who comes there first.
- With SMS on, **Text me a code instead** is under the form. The page opens on the password.
- The API is as before: an email and a mobile each have their own endpoint, and the page calls the one that fits.

Sign up keeps its tabs, which show only with SMS on. A mobile there gets a code and an email sets a password, so they are two different forms.

### 2. Every mobile is Indian

- `normalizeMobile` and `isValidMobile` (`@repo/auth/construction/mobile`) are the one rule, in the browser and on the server, for Employees, My Profile, the Company, Suppliers, Contractors, Vendors, Other Parties, Projects, Purchase Orders, Goods Received, Sales inquiries, Marketing Contacts and both imports. Anything else is refused with the code the field had.
- Letters are no longer skipped: `ravi9876543210` is not a mobile. Spaces, dashes, dots, brackets and the invisible marks a contacts app copies are.
- **Contact Number** of Equipment and **Phone** of a Prospect Company may be a landline. They take any Indian number and refuse a country code other than `+91` (`isIndianPhone`, shared kernel).
- **Emergency contact** stays free text: it holds a name and a relation as well.

## Consequences

- No migration. A number of another country that is already saved is still shown. Its form does not save again until the number is corrected or cleared.
- **Someone whose sign-in mobile is not Indian can no longer sign in with it.** Their Company admin corrects the mobile on their Employee, which moves the sign-in (CM-0053 §3). Those numbers are `identity.users.phone_number` not matching `^\+91[6-9][0-9]{9}$`.
- On a phone the field opens the email keyboard, not the number pad.
- Create Company still lists other countries. A Company there has no mobile it can enter.

## Considered options

- **Keep the tabs and open on Mobile:** it only moves the extra tap to the people who use an email.
- **Change the keyboard while typing:** phones do not swap an open keyboard reliably.
- **Take other countries when the number starts with `+`:** it catches the missing digit and keeps an NRI buyer's number. The owner chose Indian numbers on every form, Sales and Marketing too. An inquiry from abroad is saved with an email or an Indian mobile.
