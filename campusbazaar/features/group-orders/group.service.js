// SERVICE: rules for groups. The person who creates a group is its leader.
const AppError = require("../shared/AppError");
const repo = require("./group.repository");

const GROUP_TYPES = ["HALL", "CLUB", "STUDY_GROUP"];

async function createGroup(userId, input) {
  const name = String(input.name || "").trim();
  const type = String(input.type || "").toUpperCase();

  if (!name) {
    throw new AppError(400, "Group name is required.");
  }
  if (!GROUP_TYPES.includes(type)) {
    throw new AppError(400, "Type must be HALL, CLUB or STUDY_GROUP.");
  }

  const group = await repo.createGroup({ name, type, leaderId: userId });
  return getGroupDetails(group.id, userId);
}

// Adds the member names so the browser can show them.
async function withMemberDetails(group, memberRows) {
  const users = await repo.findUsers(memberRows.map((row) => row.userId));
  const members = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    isLeader: user.id === group.leaderId,
  }));

  return {
    id: group.id,
    name: group.name,
    type: group.type,
    leaderId: group.leaderId,
    members,
  };
}

async function listMyGroups(userId) {
  const groups = await repo.listGroupsForUser(userId);
  return Promise.all(groups.map((group) => withMemberDetails(group, group.members)));
}

// Loads a group and makes sure `userId` is a member. Used by other services.
async function getGroupForMember(groupId, userId) {
  const group = await repo.findGroup(groupId);
  if (!group) {
    throw new AppError(404, "Group not found.");
  }

  const membership = await repo.findMembership(groupId, userId);
  if (!membership) {
    throw new AppError(403, "You are not a member of this group.");
  }
  return group;
}

async function getGroupDetails(groupId, userId) {
  const group = await getGroupForMember(groupId, userId);
  const memberRows = await repo.listMembers(groupId);
  return withMemberDetails(group, memberRows);
}

// Only the leader may add people. They must already have an account.
async function addMember(groupId, userId, input) {
  const group = await getGroupForMember(groupId, userId);
  if (group.leaderId !== userId) {
    throw new AppError(403, "Only the group leader can add members.");
  }

  const email = String(input.email || "").trim().toLowerCase();
  if (!email) {
    throw new AppError(400, "Member email is required.");
  }

  const user = await repo.findUserByEmail(email);
  if (!user) {
    throw new AppError(404, "No account with that email. Ask them to register first.");
  }

  const already = await repo.findMembership(groupId, user.id);
  if (already) {
    throw new AppError(409, "That person is already in the group.");
  }

  await repo.addMember(groupId, user.id);
  return getGroupDetails(groupId, userId);
}

async function removeMember(groupId, userId, memberId) {
  const group = await getGroupForMember(groupId, userId);
  if (group.leaderId !== userId) {
    throw new AppError(403, "Only the group leader can remove members.");
  }
  if (memberId === group.leaderId) {
    throw new AppError(400, "The leader cannot be removed.");
  }

  const membership = await repo.findMembership(groupId, memberId);
  if (!membership) {
    throw new AppError(404, "That person is not in the group.");
  }

  await repo.removeMember(groupId, memberId);
  return getGroupDetails(groupId, userId);
}

module.exports = {
  createGroup,
  listMyGroups,
  getGroupDetails,
  getGroupForMember,
  addMember,
  removeMember,
  listMemberIds: async (groupId) => (await repo.listMembers(groupId)).map((row) => row.userId),
};
