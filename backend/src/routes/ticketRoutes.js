const express = require("express");
const router = express.Router();

const ticketController = require("../controllers/ticketController");
const { authenticate } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/roleMiddleware");
const { validateRequest } = require("../middlewares/validateRequest");
const { validateTicketSchema } = require("../validators/bookingValidator");

router.use(authenticate);

router.get("/mine", ticketController.getMyTickets);
router.post(
    "/validate",
    authorize("organizer", "admin"),
    validateRequest(validateTicketSchema),
    ticketController.validateTicket
);
router.get("/:id", ticketController.getTicketById);

module.exports = router;