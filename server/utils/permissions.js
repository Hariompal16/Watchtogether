export const Roles = Object.freeze({
  HOST: "host",
  MODERATOR: "moderator",
  PARTICIPANT: "participant",
});
const grants = {
  playback: [Roles.HOST, Roles.MODERATOR],
  manageRoles: [Roles.HOST],
  manageParticipants: [Roles.HOST],
  transferHost: [Roles.HOST],
  reviewRequests: [Roles.HOST, Roles.MODERATOR],
};
export const hasPermission = (role, action) =>
  grants[action]?.includes(role) ?? false;
export const canControlPlayback = (role) => hasPermission(role, "playback");
