const User = require("../models/User");
const AgencyMembership = require("../models/AgencyMembership");

exports.getAgencyMembers = async (req, res, next) => {
  try {
    const members = await AgencyMembership.find({
      agencyId: req.agency._id,
      status: { $in: ["active", "invited", "suspended"] },
    })
      .populate("userId", "fullName email phone profile.avatarUrl")
      .populate("invitedBy", "fullName email")
      .sort({ role: 1, createdAt: 1 });

    return res.status(200).json({ success: true, members });
  } catch (error) {
    return next(error);
  }
};

exports.inviteAgencyMember = async (req, res, next) => {
  try {
    const body = req.body || {};
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = typeof body.role === "string" ? body.role.trim().toLowerCase() : "agent";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: "A valid user email is required" });
    }
    if (!["manager", "agent"].includes(role)) {
      return res.status(400).json({ success: false, message: "Invitation role must be manager or agent" });
    }
    if (req.agencyMembership.role === "manager" && role !== "agent") {
      return res.status(403).json({ success: false, message: "Managers can invite agents only" });
    }

    const invitedUser = await User.findOne({ email }).select("_id fullName email accountStatus");
    if (!invitedUser) {
      return res.status(404).json({
        success: false,
        message: "No account exists with this email. Ask the person to register before inviting them.",
      });
    }
    if (String(invitedUser._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: "You cannot invite yourself" });
    }
    if (invitedUser.accountStatus !== "active") {
      return res.status(400).json({ success: false, message: "This user's account is not active" });
    }

    let membership = await AgencyMembership.findOne({
      agencyId: req.agency._id,
      userId: invitedUser._id,
    });

    if (membership && ["active", "invited", "suspended"].includes(membership.status)) {
      return res.status(409).json({ success: false, message: "This user already has an active, pending, or suspended membership" });
    }

    if (membership) {
      membership.role = role;
      membership.status = "invited";
      membership.invitedBy = req.user._id;
      membership.acceptedAt = null;
      membership.removedAt = null;
      await membership.save();
    } else {
      membership = await AgencyMembership.create({
        agencyId: req.agency._id,
        userId: invitedUser._id,
        role,
        status: "invited",
        invitedBy: req.user._id,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Agency invitation created. The invited user must accept it.",
      invitation: {
        _id: membership._id,
        agencyId: req.agency._id,
        agencyName: req.agency.name,
        invitedUser: {
          _id: invitedUser._id,
          fullName: invitedUser.fullName,
          email: invitedUser.email,
        },
        role: membership.role,
        status: membership.status,
      },
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMyInvitations = async (req, res, next) => {
  try {
    const invitations = await AgencyMembership.find({
      userId: req.user._id,
      status: "invited",
    })
      .populate("agencyId", "name email phone logoUrl verificationStatus status address")
      .populate("invitedBy", "fullName email")
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, invitations });
  } catch (error) {
    return next(error);
  }
};

exports.respondToInvitation = async (req, res, next) => {
  try {
    const { membershipId } = req.params;
    const decision = req.body && req.body.decision;

    if (!["accept", "decline"].includes(decision)) {
      return res.status(400).json({ success: false, message: "Decision must be accept or decline" });
    }

    const membership = await AgencyMembership.findOne({
      _id: membershipId,
      userId: req.user._id,
      status: "invited",
    }).populate("agencyId", "name status verificationStatus");

    if (!membership) {
      return res.status(404).json({ success: false, message: "Pending agency invitation not found" });
    }

    if (decision === "accept") {
      if (!membership.agencyId || membership.agencyId.status !== "active") {
        return res.status(403).json({ success: false, message: "This agency is not currently active" });
      }
      membership.status = "active";
      membership.acceptedAt = new Date();
      membership.removedAt = null;
      await membership.save();
      return res.status(200).json({
        success: true,
        message: "Agency invitation accepted",
        membership,
      });
    }

    membership.status = "declined";
    await membership.save();
    return res.status(200).json({ success: true, message: "Agency invitation declined" });
  } catch (error) {
    return next(error);
  }
};

exports.removeAgencyMember = async (req, res, next) => {
  try {
    const membership = await AgencyMembership.findOne({
      _id: req.params.membershipId,
      agencyId: req.agency._id,
      status: { $in: ["active", "invited", "suspended"] },
    });

    if (!membership) {
      return res.status(404).json({ success: false, message: "Agency membership not found" });
    }
    if (membership.role === "owner") {
      return res.status(400).json({ success: false, message: "The agency owner cannot be removed. Ownership transfer must be handled separately." });
    }

    membership.status = "removed";
    membership.removedAt = new Date();
    await membership.save();

    return res.status(200).json({ success: true, message: "Agency member removed" });
  } catch (error) {
    return next(error);
  }
};
