const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const multer = require("multer");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // Giới hạn 5MB
});

// QUAN TRỌNG: Route cụ thể phải đặt TRƯỚC route có tham số /:id
// Nếu đặt sau, Express sẽ nhầm 'enable'/'disable' là một userId

// POST /import - Import users từ Excel
router.post("/import", upload.single("file"), userController.importUsers);

// POST /enable - Kích hoạt user
router.post("/enable", userController.enableUser);

// POST /disable - Vô hiệu hoá user
router.post("/disable", userController.disableUser);

// CREATE - Tạo mới User
router.post("/", userController.createUser);


// READ ALL - Lấy toàn bộ Users
router.get("/", userController.getUsers);

// READ BY ID - Lấy User theo ID
router.get("/:id", userController.getUserById);

// UPDATE - Cập nhật User theo ID
router.put("/:id", userController.updateUser);

// DELETE (Soft) - Xoá mềm User theo ID
router.delete("/:id", userController.deleteUser);

module.exports = router;
