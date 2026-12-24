"use client";

import { useState } from "react";
import "./ChangePassword.css";

export default function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!currentPassword || !newPassword || !confirmPassword) {
      setMessage("Please fill in all fields.");
      return;
    }

    if (newPassword.length < 8) {
      setMessage("New password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage("New password and confirm password do not match.");
      return;
    }

    setMessage(
      "UI demo only. Connect this form to your backend to change the password."
    );
  };

  return (
    <div className="change-password-page">
      <div className="password-card">
        <div className="password-icon">🔐</div>

        <h1>Change Password</h1>
        <p className="password-subtitle">
          Update your password to keep your account secure.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="password-field">
            <label>Current Password</label>
            <input
              type={showPasswords ? "text" : "password"}
              placeholder="Enter current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>

          <div className="password-field">
            <label>New chnage Password</label>
            <input
              type={showPasswords ? "text" : "password"}
              placeholder="Enter new password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className="password-field">
            <label>Confirm New Password</label>
            <input
              type={showPasswords ? "text" : "password"}
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <label className="show-password">
            <input
              type="checkbox"
              checked={showPasswords}
              onChange={(e) => setShowPasswords(e.target.checked)}
            />
            Show passwords
          </label>

          {message && <div className="password-message">{message}</div>}

          <button type="submit" className="password-submit">
            Update Password
          </button>
        </form>

        <div className="password-security">
          <strong>Password tips</strong>
          <ul>
            <li>Use at least 8 characters.</li>
            <li>Combine uppercase and lowercase letters.</li>
            <li>Include numbers and special characters.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}