const User = require("../models/User");

// CREATE - Tạo mới User
exports.createUser = async (req, res) => {
  try {
    const newUser = new User(req.body);
    const result = await newUser.save();
    res.status(201).json(result);
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      return res.status(400).json({
        error: `${field === "username" ? "Username" : "Email"} '${req.body[field]}' đã tồn tại. Vui lòng chọn ${field} khác!`,
      });
    }
    res.status(400).json({ error: err.message });
  }
};

// READ ALL - Lấy tất cả Users (không bao gồm user đã xoá mềm)
exports.getUsers = async (req, res) => {
  try {
    const users = await User.find().populate("role");
    res.status(200).json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// READ BY ID - Lấy User theo ID
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).populate("role");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.status(200).json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// UPDATE - Cập nhật User theo ID
exports.updateUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!user) return res.status(404).json({ message: "User not found" });
    res.status(200).json(user);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// DELETE (Soft Delete) - Xoá mềm User (chỉ đặt isDeleted = true, không xoá thật)
exports.deleteUser = async (req, res) => {
  try {
    // Dùng findOneAndUpdate bỏ qua middleware pre-find để tìm cả document chưa bị xoá
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, isDeleted: { $ne: true } },
      { isDeleted: true },
      { new: true },
    );
    if (!user)
      return res
        .status(404)
        .json({ message: "User not found or already deleted" });
    res.status(200).json({ message: "User soft deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ENABLE - Truyền lên email và username, nếu đúng thì chuyển status = true
exports.enableUser = async (req, res) => {
  try {
    const { email, username } = req.body;

    if (!email || !username) {
      return res
        .status(400)
        .json({ message: "Vui lòng cung cấp đầy đủ email và username" });
    }

    // Dùng findOneAndUpdate trực tiếp bỏ qua middleware pre-find
    const user = await User.findOneAndUpdate(
      { email: email, username: username, isDeleted: { $ne: true } },
      { status: true },
      { new: true },
    );

    if (!user) {
      return res
        .status(404)
        .json({
          message: "Không tìm thấy user với email và username cung cấp",
        });
    }

    res
      .status(200)
      .json({ message: "User đã được kích hoạt (status = true)", user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// DISABLE - Truyền lên email và username, nếu đúng thì chuyển status = false
exports.disableUser = async (req, res) => {
  try {
    const { email, username } = req.body;

    if (!email || !username) {
      return res
        .status(400)
        .json({ message: "Vui lòng cung cấp đầy đủ email và username" });
    }

    // Dùng findOneAndUpdate trực tiếp bỏ qua middleware pre-find
    const user = await User.findOneAndUpdate(
      { email: email, username: username, isDeleted: { $ne: true } },
      { status: false },
      { new: true },
    );

    if (!user) {
      return res
        .status(404)
        .json({
          message: "Không tìm thấy user với email và username cung cấp",
        });
    }

    res
      .status(200)
      .json({ message: "User đã bị vô hiệu hoá (status = false)", user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const xlsx = require("xlsx");
const crypto = require("crypto");
const sendEmail = require("../utils/sendEmail");
const Role = require("../models/Role");

// POST /api/users/import
exports.importUsers = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Vui lòng upload file excel (user.xlsx)" });
    }

    // Đọc file excel từ buffer
    const workbook = xlsx.read(req.file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(sheet);

    // Tìm role "user"
    let userRole = await Role.findOne({ name: { $regex: /^user$/i } });
    if (!userRole) {
      userRole = new Role({ name: "user", description: "Default user role" });
      await userRole.save();
    }

    const importedUsers = [];
    const errors = [];

    // Duyệt qua từng dòng trong file excel
    for (const row of data) {
      const { username, email } = row;

      if (!username || !email) {
        errors.push({ row, message: "Thiếu username hoặc email" });
        continue;
      }

      // Tạo password ngẫu nhiên 16 kí tự
      const password = crypto.randomBytes(8).toString("hex");

      try {
        const newUser = new User({
          username,
          email,
          password,
          role: userRole._id,
        });

        await newUser.save();

        // Gửi email
        const message = `Xin chào ${username},\n\nTài khoản của bạn đã được tạo thành công.\nUsername: ${username}\nPassword: ${password}\n\nVui lòng giữ mật khẩu này an toàn.`;
        
        await sendEmail({
          email: email,
          subject: "Thông tin tạo tài khoản mới",
          message: message,
        });

        importedUsers.push(newUser);
      } catch (err) {
        errors.push({ row, message: err.message });
      }
    }

    res.status(200).json({
      message: "Import hoàn tất",
      successful: importedUsers.length,
      failed: errors.length,
      errors,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
