import {
  createAccountActivityHandlers,
  createAccountDeletionHandlers,
  createDeviceHandlers,
} from "@/src/organization/infrastructure/create-account-handlers";

import { deleteMessagingOfUser, pushSessions } from "./push-subscriptions";

/** My Profile → Devices, with messaging's push subscriptions (CM-907). */
export const deviceHandlers = createDeviceHandlers({ push: pushSessions() });

/** Sign-ins and passwords, for the Feed (ADR CM-0082 §4). */
export const accountActivity = createAccountActivityHandlers();

/** Delete My Account, also clearing the User's messaging data (CM-907). */
export const accountDeletionHandlers = createAccountDeletionHandlers({
  hooks: [deleteMessagingOfUser],
});
