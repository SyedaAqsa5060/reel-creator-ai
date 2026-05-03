import { Router, type IRouter } from "express";
import healthRouter from "./health";
import reelsRouter from "./reels";

const router: IRouter = Router();

router.use(healthRouter);
router.use(reelsRouter);

export default router;
