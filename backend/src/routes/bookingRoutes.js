const express = require("express");
const router = express.Router();

const bookingController = require("../controllers/bookingController");
const { authenticate } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/roleMiddleware");
const { validateRequest } = require("../middlewares/validateRequest");
const {
    createBookingSchema,
    cancelBookingSchema,
} = require("../validators/bookingValidator");

router.use(authenticate);

router.post("/", validateRequest(createBookingSchema), bookingController.createBooking);
router.get("/mine", bookingController.getMyBookings);
router.get(
    "/event/:eventId",
    authorize("organizer", "admin"),
    bookingController.getEventBookings
);
router.get("/:id", bookingController.getBookingById);
router.patch(
    "/:id/cancel",
    validateRequest(cancelBookingSchema),
    bookingController.cancelBooking
);

module.exports = router;