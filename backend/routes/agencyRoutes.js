const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { requireAgencyMembership } = require("../middleware/agencyMiddleware");
const {
  createAgency,
  getMyAgencies,
  getAgency,
  updateAgency,
} = require("../controllers/agencyController");
const {
  getAgencyMembers,
  inviteAgencyMember,
  getMyInvitations,
  respondToInvitation,
  removeAgencyMember,
} = require("../controllers/agencyMembershipController");

const router = express.Router();

router.use(protect);

// Personal agency resources and invitations.
router.post("/", createAgency);
router.get("/mine", getMyAgencies);
router.get("/invitations/mine", getMyInvitations);
router.post("/invitations/:membershipId/respond", respondToInvitation);

// Agency-specific resources. Membership middleware verifies active membership and role.
router.get("/:agencyId", requireAgencyMembership(), getAgency);
router.patch("/:agencyId", requireAgencyMembership("owner", "manager"), updateAgency);
router.get("/:agencyId/members", requireAgencyMembership("owner", "manager", "agent"), getAgencyMembers);
router.post("/:agencyId/members/invite", requireAgencyMembership("owner", "manager"), inviteAgencyMember);
router.delete("/:agencyId/members/:membershipId", requireAgencyMembership("owner"), removeAgencyMember);

module.exports = router;
