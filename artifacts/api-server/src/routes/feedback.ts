import { Router } from "express";
import { sendFeedbackEmail } from "../lib/email";
import { z } from "zod";

const router = Router();

const FeedbackBody = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  subject: z.string().min(1).max(200),
  message: z.string().min(10).max(2000),
});

router.post("/feedback", async (req, res): Promise<void> => {
  const parsed = FeedbackBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid feedback data. Please fill all fields." });
    return;
  }

  const { name, email, subject, message } = parsed.data;

  try {
    await sendFeedbackEmail(email, name, subject, message);
    res.json({ success: true, message: "Feedback sent successfully. Thank you!" });
  } catch (err: any) {
    console.error("Failed to send feedback email:", err.message);
    res.status(500).json({ error: "Failed to send feedback. Please try again later." });
  }
});

export default router;
