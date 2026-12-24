/** Human copy for a failed password change; Better Auth's own English never reaches the page. */
export const passwordFailureMessage = (failure: {
  code?: string;
  status: number;
}) => {
  if (failure.code === "INVALID_PASSWORD")
    return "That isn't your current password. Nothing was changed.";
  if (failure.status === 401)
    return "You're signed out. Sign in again, then change your password.";
  if (failure.status === 429)
    return "Too many attempts. Wait a minute, then try again.";
  return "We couldn't change your password. Try again in a moment.";
};
