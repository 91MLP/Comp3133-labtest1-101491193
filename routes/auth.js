const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

const router = express.Router();

// POST /api/signup
router.post("/signup", async (req, res) => {
  try {
    const { username, firstname, lastname, password } = req.body;

    if (!username || !firstname || !lastname || !password) {
      return res.status(400).json({ status: "fail", message: "Missing fields" });
    }

    const exists = await User.findOne({ username: username.trim() });
    if (exists) {
      return res.status(409).json({ status: "fail", message: "Username already exists" });
    }

    const hash = await bcrypt.hash(password, 10);
    await User.create({
      username: username.trim(),
      firstname: firstname.trim(),
      lastname: lastname.trim(),
      password: hash
    });

    res.json({ status: "success", message: "Signup successful" });
  } catch (err) {
    res.status(500).json({ status: "fail", message: "Server error" });
  }
});

// POST /api/login
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ status: "fail", message: "Missing fields" });
    }

    const user = await User.findOne({ username: username.trim() });
    if (!user) {
      return res.status(401).json({ status: "fail", message: "Invalid credentials" });
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ status: "fail", message: "Invalid credentials" });
    }

    // session 用 localStorage 存 username（前端做），这里仅返回成功
    res.json({
      status: "success",
      message: "Login successful",
      data: { username: user.username, firstname: user.firstname, lastname: user.lastname }
    });
  } catch (err) {
    res.status(500).json({ status: "fail", message: "Server error" });
  }
});

module.exports = router;
