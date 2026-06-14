import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import friendsRouter from "./friends";
import messagesRouter from "./messages";
import conversationsRouter from "./conversations";
import storageRouter from "./storage";
import groupsRouter from "./groups";
import adminRouter from "./admin";
import statusesRouter from "./statuses";
import feedbackRouter from "./feedback";
import callsRouter from "./calls";
import pushTokensRouter from "./pushTokens";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(friendsRouter);
router.use(messagesRouter);
router.use(conversationsRouter);
router.use(groupsRouter);
router.use(statusesRouter);
router.use(adminRouter);
router.use(feedbackRouter);
router.use(callsRouter);
router.use(pushTokensRouter);

export default router;
