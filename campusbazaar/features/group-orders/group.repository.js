// REPOSITORY: database access for order groups (hall / club / study group).
const prisma = require("../../db");

// Creates the group and adds the leader as the first member.
function createGroup({ name, type, leaderId }) {
  return prisma.orderGroup.create({
    data: {
      name,
      type,
      leaderId,
      members: { create: [{ userId: leaderId }] },
    },
  });
}

function findGroup(id) {
  return prisma.orderGroup.findUnique({ where: { id } });
}

function findMembership(groupId, userId) {
  return prisma.orderGroupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
  });
}

// Every group this user belongs to, with its member rows.
function listGroupsForUser(userId) {
  return prisma.orderGroup.findMany({
    where: { members: { some: { userId } } },
    include: { members: true },
    orderBy: { createdAt: "desc" },
  });
}

function listMembers(groupId) {
  return prisma.orderGroupMember.findMany({ where: { groupId } });
}

function addMember(groupId, userId) {
  return prisma.orderGroupMember.create({ data: { groupId, userId } });
}

function removeMember(groupId, userId) {
  return prisma.orderGroupMember.delete({
    where: { groupId_userId: { groupId, userId } },
  });
}

// Names and emails for a list of user ids (our member table has no relation).
function findUsers(ids) {
  return prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, email: true },
  });
}

function findUserByEmail(email) {
  return prisma.user.findUnique({ where: { email } });
}

module.exports = {
  createGroup,
  findGroup,
  findMembership,
  listGroupsForUser,
  listMembers,
  addMember,
  removeMember,
  findUsers,
  findUserByEmail,
};
