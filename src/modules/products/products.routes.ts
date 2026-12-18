import { Router } from "express";
import { protect } from "../../middlewares/auth.middleware";
import { requirePermission } from "../../middlewares/permission.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import { enquiryLimiter } from "../../middlewares/rateLimiter.middleware";
import * as controller from "./products.controller";
import { readProductImage, uploadProductImage } from "../upload/upload.controller";
import {
  createCategorySchema,
  updateCategorySchema,
  createProductSchema,
  updateProductSchema,
  idParamSchema,
  saveDefaultProductSchema,
  updateEnquirySchema,
} from "./products.schema";

/** Admin panel: /api/cms/products — catalogue (Content permission) and enquiries (Enquiries permission) */
export const productsAdminRouter = Router();

const canView = requirePermission("perm_content_view", "perm_content_edit");
const canEdit = requirePermission("perm_content_edit");
const canViewEnquiries = requirePermission("perm_enquiries_view", "perm_enquiries_reply");
const canReplyEnquiries = requirePermission("perm_enquiries_reply");

productsAdminRouter.use(protect);
productsAdminRouter.post("/media", canEdit, readProductImage, uploadProductImage);

productsAdminRouter.get("/categories", canView, controller.listCategories);
productsAdminRouter.post("/categories", canEdit, validateRequest(createCategorySchema), controller.createCategory);
productsAdminRouter.put("/categories/:id", canEdit, validateRequest(updateCategorySchema), controller.updateCategory);
productsAdminRouter.delete("/categories/:id", canEdit, validateRequest(idParamSchema), controller.deleteCategory);

productsAdminRouter.get("/enquiries", canViewEnquiries, controller.listEnquiries);
productsAdminRouter.patch("/enquiries/:id", canReplyEnquiries, validateRequest(updateEnquirySchema), controller.updateEnquiry);
productsAdminRouter.delete("/enquiries/:id", canReplyEnquiries, validateRequest(idParamSchema), controller.deleteEnquiry);

productsAdminRouter.post("/import-defaults", canEdit, controller.importDefaultProducts);
productsAdminRouter.get("/website-defaults", canView, controller.listMissingDefaultProducts);
productsAdminRouter.post("/website-defaults/:slug", canEdit, validateRequest(saveDefaultProductSchema), controller.saveDefaultProduct);

productsAdminRouter.get("/", canView, controller.listProducts);
productsAdminRouter.get("/:id", canView, validateRequest(idParamSchema), controller.getProduct);
productsAdminRouter.post("/", canEdit, validateRequest(createProductSchema), controller.createProduct);
productsAdminRouter.put("/:id", canEdit, validateRequest(updateProductSchema), controller.updateProduct);
productsAdminRouter.delete("/:id", canEdit, validateRequest(idParamSchema), controller.deleteProduct);

/** Website: /api/website/products — public catalogue (active only) and the enquiry forms */
export const productsPublicRouter = Router();

productsPublicRouter.get("/", controller.getPublicProducts);
productsPublicRouter.get("/categories", controller.getPublicCategories);
productsPublicRouter.post("/enquiries", enquiryLimiter, controller.createEnquiry);
productsPublicRouter.get("/:slug", controller.getPublicProduct);
