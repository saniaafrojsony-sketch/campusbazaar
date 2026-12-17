const service = require("./group.service");
const { sendError } = require("../shared/respond");

// POST /api/groups   body: { name, type }
async function createGroup(req, res) {
  try {
    const group = await service.createGroup(req.session.user.id, req.body);
    res.status(201).json({ group });
  } catch (error) {
    sendError(res, error, "Could not create the group.");
  }
}

// GET /api/groups
async function listMyGroups(req, res) {
  try {
    const groups = await service.listMyGroups(req.session.user.id);
    res.json({ groups });
  } catch (error) {
    sendError(res, error, "Could not load your groups.");
  }
}

// GET /api/groups/:id
async function getGroup(req, res) {
  try {
    const group = await service.getGroupDetails(
      Number(req.params.id),
      req.session.user.id
    );
    res.json({ group });
  } catch (error) {
    sendError(res, error, "Could not load the group.");
  }
}

// POST /api/groups/:id/members   body: { email }
async function addMember(req, res) {
  try {
    const group = await service.addMember(
      Number(req.params.id),
      req.session.user.id,
      req.body
    );
    res.status(201).json({ group });
  } catch (error) {
    sendError(res, error, "Could not add the member.");
  }
}

// DELETE /api/groups/:id/members/:userId
async function removeMember(req, res) {
  try {
    const group = await service.removeMember(
      Number(req.params.id),
      req.session.user.id,
      Number(req.params.userId)
    );
    res.json({ group });
  } catch (error) {
    sendError(res, error, "Could not remove the member.");
  }
}

module.exports = { createGroup, listMyGroups, getGroup, addMember, removeMember };
