const { logError, db, removeFile, sendTelegramMessagenewLogin, parseUserAgent, getLocationFromIP } = require("../util/helper");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const config = require("../util/config");
const { json } = require("express");
const { OAuth2Client } = require('google-auth-library');



// const GOOGLE_CLIENT_ID ="[REMOVED]";
// const GOOGLE_CLIENT_SECRET = "[REMOVED]"; 
// const GOOGLE_REDIRECT_URI ="http://localhost:8080/api/auth/google/callback";
// const FRONTEND_URL ="http://localhost:3000"

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI;
const FRONTEND_URL = process.env.FRONTEND_URL;



const googleClient = new OAuth2Client(
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI
);


exports.getList = async (req, res) => {
  try {
    let sql = `
      SELECT  
        u.id, 
        u.name, 
        u.barcode, 
        u.username, 
        u.branch_name, 
        u.create_by, 
        u.create_at, 
        u.address, 
        u.tel, 
        u.is_active, 
        u.profile_image, 
        u.group_id,
        r.name AS role_name 
      FROM user u 
      INNER JOIN role r ON u.role_id = r.id 
      INNER JOIN user cu ON cu.group_id = u.group_id
      WHERE cu.id = :current_user_id
      ORDER BY u.create_at DESC
    `;

    const [list] = await db.query(sql, {
      current_user_id: req.current_id // មកពី token validation 
    });

    const [role] = await db.query(
      "SELECT id AS value, name AS label FROM role"
    );

    res.json({
      list,
      role,
    });
  } catch (error) {
    logError("auth.getList", error, res);
  }
};




exports.updateuserProfile = async (req, res) => {
  const { userId } = req.params;

  try {
    const { name, username, password } = req.body;
    const profileImage = req.file?.filename;

    let sql = "UPDATE user SET name = ?, username = ?";
    let params = [name, username];

    if (password && password.trim() !== '') {
      const hashedPassword = bcrypt.hashSync(password, 10);
      sql += ", password = ?";
      params.push(hashedPassword);
    }

    if (profileImage) {
      sql += ", profile_image = ?";
      params.push(profileImage);
    }

    sql += " WHERE id = ?";
    params.push(userId);

    const [result] = await db.query(sql, params);

    if (result.affectedRows > 0) {
      const [updatedUser] = await db.query(
        "SELECT id, name, username, profile_image FROM user WHERE id = ?",
        [userId]
      );

      res.json({
        success: true,
        message: "Profile updated successfully",
        profile: updatedUser[0]
      });
    } else {
      res.status(404).json({ success: false, message: "User not found or no changes made" });
    }
  } catch (error) {
    console.error("Error updating profile:", error);
    res.status(500).json({ success: false, message: "Failed to update profile" });
  }
};

exports.getuserProfile = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    const sql = `
      SELECT 
        u.id, 
        u.name, 
        u.username, 
        u.profile_image, 
        u.address, 
        u.tel, 
        u.branch_name, 
        u.is_active, 
        r.name AS role_name 
      FROM user u 
      INNER JOIN role r ON u.role_id = r.id 
      WHERE u.id = ?
    `;

    const [user] = await db.query(sql, [userId]);

    if (user.length > 0) {
      res.json({ profile: user[0] });
    } else {
      res.status(404).json({ message: "User not found" });
    }
  } catch (error) {
    logError("auth.getUserProfile", error, res);
  }
};

exports.update = async (req, res) => {
  try {
    // Check if a password is provided for update
    let password = req.body.password;

    // Only hash the password if it's being updated (if password exists)
    if (password) {
      password = bcrypt.hashSync(password, 10); // Hash the password
    }

    // Handle profile image upload or removal
    let profileImage = req.body.profile_image;

    if (req.file) {
      profileImage = req.file.filename; // New image uploaded
    }

    if (req.body.profile_image_remove === "1") {
      removeFile(req.body.profile_image); // Remove the old image file
      profileImage = null; // Set profile_image to NULL in the database
    }

    // Create the SQL query
    let sql = `
      UPDATE user SET
        name = :name,
        username = :username,
        role_id = :role_id,
        ${password ? "password = :password," : ""}
        tel = :tel,
        branch_name = :branch_name,
        is_active = :is_active,
        address = :address,
        profile_image = :profile_image,
        create_by = :create_by,
        create_at = :create_at
      WHERE id = :id
    `;

    // Prepare the query parameters
    const queryParams = {
      ...req.body,
      password: password || req.body.password, // If no new password, retain the original password
      profile_image: profileImage, // Set the new profile image filename
      create_by: req.auth?.name,
      create_at: new Date(), // Use current timestamp
    };

    // Execute the query
    const [data] = await db.query(sql, queryParams);

    res.json({
      data: data,
      message: "Update success!",
    });
  } catch (error) {
    logError("user.update", error, res);
  }
};


exports.register = async (req, res) => {
  try {
    let password = bcrypt.hashSync(req.body.password, 10);

    const { role_id, group_id, name, username, address, tel, branch_name, barcode, status } = req.body;

    // Insert into the user table
    let userSql = `
      INSERT INTO user (
        role_id, group_id, name, username, password, is_active, address, tel, branch_name, barcode, profile_image, create_by, create_at
      ) VALUES (
        :role_id, :group_id, :name, :username, :password, :is_active, :address, :tel, :branch_name, :barcode, :profile_image, :create_by, :create_at
      );
    `;

    let userData = await db.query(userSql, {
      role_id,
      group_id,
      name,
      username,
      password,
      is_active: status,
      address,
      tel,
      branch_name,
      barcode,
      profile_image: req.file?.filename,
      create_by: req.auth?.name,
      create_at: new Date(),
    });

    let userId = userData.insertId || userData[0]?.insertId;

    if (!userId) {
      const findUserSql = `SELECT id FROM user WHERE username = :username LIMIT 1`;
      const userResult = await db.query(findUserSql, { username });
      userId = userResult[0]?.id;

      if (!userId) {
        throw new Error("Failed to retrieve the newly created user ID");
      }
    }

    let rolesSql = `
      INSERT INTO user_roles (user_id, role_id) 
      VALUES (:user_id, :role_id);
    `;

    await db.query(rolesSql, {
      user_id: userId,
      role_id,
    });

    res.json({
      message: "Create new account success!",
      body: req.body,
      data: userData,
      file: req.file
    });
  } catch (error) {
    logError("auth.register", error, res);
  }
};
exports.newBarcode = async (req, res) => {
  try {
    var sql = `
      SELECT CONCAT('U', LPAD(COALESCE(MAX(id), 0) + 1, 3, '0')) AS barcode 
      FROM user
    `;
    var [data] = await db.query(sql);

    // If no users exist, default to "U001"
    let barcode = data[0]?.barcode || "U001";

    res.json({ barcode });
  } catch (error) {
    logError("barcode.create", error, res);
  }
};


isExistBarcode = async (barcode) => {
  try {
    var sql = "SELECT COUNT(id) as Total FROM user WHERE barcode=:barcode";
    var [data] = await db.query(sql, {
      barcode: barcode,
    });
    if (data.length > 0 && data[0].Total > 0) {
      return true; // ស្ទួន
    }
    return false; // អត់ស្ទួនទេ
  } catch (error) {
    logError("barcode.create", error, res);
  }
};
exports.remove = async (req, res) => {
  try {
    // Get the user's profile image before deleting
    const [user] = await db.query("SELECT profile_image FROM user WHERE id = :id", {
      id: req.body.id,
    });

    // Delete the user
    const [data] = await db.query("DELETE FROM user WHERE id = :id", {
      id: req.body.id,
    });

    // Remove the profile image file if it exists
    if (user[0]?.profile_image) {
      removeFile(user[0].profile_image);
    }

    res.json({
      data: data,
      message: "Data delete success!",
    });
  } catch (error) {
    logError("user.remove", error, res);
  }
};

exports.login = async (req, res) => {
  try {
    let { password, username } = req.body;

    // Validate input
    if (!username || !password) {
      return res.status(400).json({
        error: {
          message: "Username and password are required!",
          message_kh: "ត្រូវការ Username និង Password!"
        }
      });
    }

    let sql =
      "SELECT " +
      " u.*," +
      " r.name as role_name" +
      " FROM user u " +
      " INNER JOIN role r ON u.role_id = r.id " +
      " WHERE u.username=:username ";

    let [data] = await db.query(sql, {
      username: username,
    });

    // ⚠️ USERNAME DOESN'T EXIST - Return 401 status
    if (data.length == 0) {
      return res.status(401).json({
        error: {
          username: "Username doesn't exist!",
          username_kh: "មិនមាន Username នេះទេ!"
        }
      });
    }

    let dbPass = data[0].password;
    let isCorrectPass = bcrypt.compareSync(password, dbPass);

    // ⚠️ WRONG PASSWORD - Return 401 status
    if (!isCorrectPass) {
      // Log failed login attempt
      try {
        await exports.logLoginActivity({
          user_id: data[0].id,
          username: data[0].username,
          ip_address: req.ip ||
            req.headers['x-forwarded-for']?.split(',')[0] ||
            'Unknown',
          user_agent: req.get('User-Agent') || 'Unknown',
          device_info: JSON.stringify({}),
          location_info: JSON.stringify({}),
          login_time: new Date(),
          status: 'failed'
        });
      } catch (logError) {
        console.error("Failed to log failed attempt:", logError);
      }

      return res.status(401).json({
        error: {
          password: "Password incorrect!",
          password_kh: "ពាក្យសម្ងាត់មិនត្រឹមត្រូវ!"
        }
      });
    }

    // ✅ LOGIN SUCCESSFUL - Continue with authentication
    delete data[0].password;
    let obj = {
      profile: data[0],
      permission: await getPermissionByUser(data[0].id),
    };

    // Generate tokens
    const accessToken = await getAccessToken(obj);
    const refreshToken = await getRefreshToken({ user_id: data[0].id });

    // Store refresh token in database
    await storeRefreshToken(data[0].id, refreshToken);

    // Enhanced login information
    const loginTime = new Date().toLocaleString('en-US', {
      timeZone: 'Asia/Phnom_Penh',
      dateStyle: 'full',
      timeStyle: 'long'
    });

    const userAgent = req.get('User-Agent') || 'Unknown';
    const clientIP = req.ip ||
      req.headers['x-forwarded-for']?.split(',')[0] ||
      req.connection.remoteAddress ||
      req.socket.remoteAddress ||
      'Unknown';

    // Parse device info from user agent
    const deviceInfo = parseUserAgent(userAgent);

    // Get location info (if available)
    const locationInfo = await getLocationFromIP(clientIP);

    // Enhanced Telegram alert message with detailed information
    const alertMessage = `
🔐 <b>ការជូនដំណឹងចូលប្រើប្រាស់ថ្មី / New Login Alert</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━

👤 <b>អ្នកប្រើប្រាស់ / User:</b> ${data[0].name || 'N/A'}
🆔 <b>Username:</b> ${data[0].username}
📧 <b>Email:</b> ${data[0].email || 'N/A'}
🎭 <b>តួនាទី / Role:</b> ${data[0].role_name}
🏢 <b>សាខា / Branch:</b> ${data[0].branch_name || 'N/A'}
📱 <b>ទូរស័ព្ទ / Tel:</b> ${data[0].tel || 'N/A'}

━━━━━━━━━━━━━━━━━━━━━━━━━━
⏰ <b>ពេលវេលា / Login Time:</b> 
${loginTime}

🌐 <b>អាសយដ្ឋាន IP / IP Address:</b> 
<code>${clientIP}</code>

${locationInfo ? `
📍 <b>ទីតាំង / Location:</b>
   • Country: ${locationInfo.country || 'Unknown'}
   • City: ${locationInfo.city || 'Unknown'}
   • ISP: ${locationInfo.isp || 'Unknown'}
` : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━
💻 <b>ព័ត៌មានឧបករណ៍ / Device Information:</b>

🖥️ <b>Platform:</b> ${deviceInfo.platform}
🌐 <b>Browser:</b> ${deviceInfo.browser} ${deviceInfo.version}
📱 <b>Device Type:</b> ${deviceInfo.deviceType}
🔧 <b>OS:</b> ${deviceInfo.os}

<b>User Agent:</b>
<code>${userAgent.substring(0, 100)}${userAgent.length > 100 ? '...' : ''}</code>

━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ <b>Status:</b> Login successful!
🔑 <b>Session ID:</b> ${data[0].id}
🆔 <b>User ID:</b> ${data[0].id}

━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️ <b>សេចក្តីជូនដំណឹង / Security Notice:</b>
If this wasn't you, please change your password immediately!
ប្រសិនបើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់របស់អ្នកភ្លាមៗ!
    `;

    // Send Telegram notification (non-blocking)
    sendTelegramMessagenewLogin(alertMessage).catch(err => {
      console.error("Failed to send Telegram alert:", err.message);
    });

    // Log successful login activity to database
    try {
      await exports.logLoginActivity({
        user_id: data[0].id,
        username: data[0].username,
        ip_address: clientIP,
        user_agent: userAgent,
        device_info: JSON.stringify(deviceInfo),
        location_info: JSON.stringify(locationInfo),
        login_time: new Date(),
        status: 'success'
      });
    } catch (logError) {
      console.error("Failed to log successful login:", logError);
    }

    // Return success response
    return res.status(200).json({
      message: "Login success",
      message_kh: "ចូលប្រើប្រាស់បានជោគជ័យ",
      ...obj,
      access_token: accessToken,
      refresh_token: refreshToken,
      login_details: {
        login_time: loginTime,
        ip_address: clientIP,
        device: deviceInfo.platform,
        browser: deviceInfo.browser
      }
    });

  } catch (error) {
    console.error("Login error:", error);
    logError("auth.login", error, res);

    return res.status(500).json({
      error: {
        message: "Internal server error",
        message_kh: "មានបញ្ហាកើតឡើង សូមព្យាយាមម្តងទៀត"
      }
    });
  }
};

// Helper function to log login activity
exports.logLoginActivity = async (activityData) => {
  try {
    const sql = `
      INSERT INTO login_activity 
      (user_id, username, ip_address, user_agent, device_info, location_info, login_time, status)
      VALUES 
      (:user_id, :username, :ip_address, :user_agent, :device_info, :location_info, :login_time, :status)
    `;

    await db.query(sql, activityData);
    return true;
  } catch (error) {
    console.error("Error logging login activity:", error);
    return false;
  }
};
exports.logLoginActivity = async (loginData) => {
  try {
    const sql = `
      INSERT INTO login_history (
        user_id, username, ip_address, user_agent, 
        device_info, location_info, login_time, status
      ) VALUES (
        :user_id, :username, :ip_address, :user_agent,
        :device_info, :location_info, :login_time, :status
      )
    `;

    await db.query(sql, loginData);
  } catch (error) {
    console.error('Error logging login activity:', error);
  }
}
exports.refreshToken = async (req, res) => {
  try {
    const { refresh_token } = req.body;

    if (!refresh_token) {
      return res.status(401).json({
        message: "Refresh token is required",
        error: { name: "MissingRefreshToken" }
      });
    }

    // Verify refresh token
    jwt.verify(refresh_token, config.config.token.refresh_token_key, async (error, decoded) => {
      if (error) {
        return res.status(401).json({
          message: "Invalid refresh token",
          error: { name: "InvalidRefreshToken", details: error.message }
        });
      }

      const userId = decoded.user_id;

      try {
        // Check if refresh token exists in database and is valid
        const isValidToken = await validateRefreshToken(userId, refresh_token);
        if (!isValidToken) {
          return res.status(401).json({
            message: "Invalid or expired refresh token",
            error: { name: "TokenExpiredError" }
          });
        }

        // Get user data
        let sql =
          "SELECT " +
          " u.*," +
          " r.name as role_name" +
          " FROM user u " +
          " INNER JOIN role r ON u.role_id = r.id " +
          " WHERE u.id = :userId ";

        let [userData] = await db.query(sql, { userId });

        if (userData.length === 0) {
          return res.status(404).json({
            message: "User not found",
            error: { name: "UserNotFound" }
          });
        }

        delete userData[0].password;
        let obj = {
          profile: userData[0],
          permission: await getPermissionByUser(userData[0].id),
        };

        // Generate new access token
        const newAccessToken = await getAccessToken(obj);

        // Generate new refresh token (token rotation for security)
        const newRefreshToken = await getRefreshToken({ user_id: userId });
        await updateRefreshToken(userId, refresh_token, newRefreshToken);

        res.json({
          message: "Token refreshed successfully",
          access_token: newAccessToken,
          refresh_token: newRefreshToken,
        });

      } catch (dbError) {
        console.error("Database error during token refresh:", dbError);
        return res.status(500).json({
          message: "Internal server error",
          error: { name: "DatabaseError" }
        });
      }
    });
  } catch (error) {
    logError("auth.refreshToken", error, res);
  }
};

exports.profile = async (req, res) => {
  try {
    res.json({
      profile: req.profile,
    });
  } catch (error) {
    logError("auth.register", error, res);
  }
};

exports.validate_token = (permission_name) => {
  return (req, res, next) => {
    const authorization = req.headers.authorization;
    let token_from_client = null;

    if (authorization && authorization.startsWith('Bearer ')) {
      token_from_client = authorization.slice(7); // Remove 'Bearer ' prefix
    }

    if (!token_from_client) {
      return res.status(401).json({
        message: "Unauthorized - No token provided",
        error: { name: "NoTokenProvided" }
      });
    }

    jwt.verify(
      token_from_client,
      config.config.token.access_token_key,
      (error, result) => {
        if (error) {
          if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
              message: "Token expired",
              error: { name: "TokenExpiredError" }
            });
          } else {
            return res.status(401).json({
              message: "Invalid token",
              error: { name: "InvalidToken", details: error.message }
            });
          }
        }

        // Check permissions if required
        if (permission_name) {
          const findIndex = result.data.permission?.findIndex(
            (item) => item.name === permission_name
          );
          if (findIndex === -1) {
            return res.status(403).json({
              message: "Forbidden - Insufficient permissions",
              error: { name: "InsufficientPermissions" }
            });
          }
        }

        req.current_id = result.data.profile.id;
        req.auth = result.data.profile;
        req.permission = result.data.permission;
        next();
      }
    );
  };
};

const getRefreshToken = async (userData) => {
  const refresh_token = await jwt.sign(
    userData,
    config.config.token.refresh_token_key,
    {
      expiresIn: "7d",
    }
  );
  return refresh_token;
};


const validateRefreshToken = async (userId, refreshToken) => {
  try {
    const sql = `
      SELECT id FROM refresh_tokens 
      WHERE user_id = :user_id AND token = :token AND expires_at > NOW() AND is_revoked = 0
    `;

    const [result] = await db.query(sql, {
      user_id: userId,
      token: refreshToken,
    });

    return result.length > 0;
  } catch (error) {
    console.error("Error validating refresh token:", error);
    return false;
  }
};

const updateRefreshToken = async (userId, oldToken, newToken) => {
  try {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const sql = `
      UPDATE refresh_tokens 
      SET token = :new_token, expires_at = :expires_at, created_at = :created_at
      WHERE user_id = :user_id AND token = :old_token
    `;

    await db.query(sql, {
      user_id: userId,
      old_token: oldToken,
      new_token: newToken,
      expires_at: expiresAt,
      created_at: new Date(),
    });
  } catch (error) {
    console.error("Error updating refresh token:", error);
    throw error;
  }
};


const revokeRefreshToken = async (userId, refreshToken) => {
  try {
    const sql = `
      UPDATE refresh_tokens 
      SET is_revoked = 1 
      WHERE user_id = :user_id AND token = :token
    `;

    await db.query(sql, {
      user_id: userId,
      token: refreshToken,
    });
  } catch (error) {
    console.error("Error revoking refresh token:", error);
    throw error;
  }
};



const getPermissionByUser = async (user_id) => {
  let sql =
    "   SELECT  " +
    " DISTINCT " +
    " p.id, " +
    " p.name, " +
    " p.group, " +
    " p.is_menu_web, " +
    " p.web_route_key " +
    " FROM permissions  p " +
    " INNER JOIN permission_roles pr ON p.id = pr.permission_id " +
    " INNER JOIN `role` r ON pr.role_id = r.id " +
    " INNER JOIN user_roles ur ON r.id = ur.role_id " +
    " WHERE ur.user_id = :user_id; "


  const [permission] = await db.query(sql, { user_id })
  return permission;


}

const getAccessToken = async (paramData) => {
  const access_token = await jwt.sign(
    { data: paramData },
    config.config.token.access_token_key,
    {
      expiresIn: "7d",
    }
  );
  return access_token;
};


const storeRefreshToken = async (userId, refreshToken) => {
  try {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days from now



    const sql = `
      INSERT INTO refresh_tokens (user_id, token, expires_at, created_at)
      VALUES (:user_id, :token, :expires_at, :created_at)
      ON DUPLICATE KEY UPDATE
      token = :token,
      expires_at = :expires_at,
      created_at = :created_at
    `;

    await db.query(sql, {
      user_id: userId,
      token: refreshToken,
      expires_at: expiresAt,
      created_at: new Date(),
    });
  } catch (error) {
    console.error("Error storing refresh token:", error);
    throw error;
  }
};


exports.updateUserProfile = async (req, res) => {
  try {
    const { username, password, address, tel } = req.body;
    const userId = req.user.id; // Assuming user ID is available in the request

    let hashedPassword;
    if (password) {
      hashedPassword = await bcrypt.hash(password, 10); // Hash the new password
    }

    // Update the user's profile in the database
    const sql = `
      UPDATE user SET
        username = :username,
        ${password ? "password = :password," : ""}
        address = :address,
        tel = :tel
      WHERE id = :userId
    `;

    await db.query(sql, {
      username,
      password: hashedPassword,
      address,
      tel,
      userId,
    });

    res.json({ message: "Profile updated successfully" });
  } catch (error) {
    console.error("Error updating profile:", error);
    res.status(500).json({ message: "Failed to update profile" });
  }
};




exports.getUserProfile = async (req, res) => {
  try {
    const userId = req.user.id; // Assuming user ID is available in the request

    // Fetch the user's profile from the database
    const sql = `
      SELECT id, username, address, tel, profile_image 
      FROM user 
      WHERE id = :userId
    `;
    const [user] = await db.query(sql, { userId });

    if (!user[0]) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ profile: user[0] });
  } catch (error) {
    console.error("Error retrieving profile:", error);
    res.status(500).json({ message: "Failed to retrieve profile" });
  }
};


exports.googleOAuth = async (req, res) => {
  try {
    const authorizeUrl = googleClient.generateAuthUrl({
      access_type: 'offline',
      scope: [
        'https://www.googleapis.com/auth/userinfo.profile',
        'https://www.googleapis.com/auth/userinfo.email'
      ],
      prompt: 'consent'
    });

    console.log('🔵 Redirecting to Google OAuth:', authorizeUrl);
    res.redirect(authorizeUrl);
  } catch (error) {
    console.error("❌ Google OAuth Error:", error);
    res.status(500).json({
      error: "Failed to initiate Google OAuth",
      message: error.message
    });
  }
};

exports.googleOAuthCallback = async (req, res) => {
  try {
    const { code } = req.query;

    if (!code) {
      console.error('❌ No authorization code received');
      return res.redirect(`${FRONTEND_URL}/login?error=no_code`);
    }

    console.log('✅ Authorization code received, exchanging for tokens...');

    // Exchange code for tokens
    const { tokens } = await googleClient.getToken(code);
    googleClient.setCredentials(tokens);

    console.log('✅ Tokens received from Google');

    // Get user info from Google
    const ticket = await googleClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: GOOGLE_CLIENT_ID
    });

    const payload = ticket.getPayload();
    console.log('✅ User info retrieved:', payload.email);

    const googleUser = {
      google_id: payload.sub,
      email: payload.email,
      name: payload.name,
      profile_image: payload.picture,
      email_verified: payload.email_verified
    };

    // Check if user exists
    let sql = "SELECT * FROM user WHERE email = :email";
    let [existingUser] = await db.query(sql, { email: googleUser.email });

    let user;

    if (existingUser.length > 0) {
      console.log('✅ Existing user found:', googleUser.email);
      user = existingUser[0];

      if (!user.google_id) {
        await db.query(
          "UPDATE user SET google_id = :google_id WHERE id = :id",
          { google_id: googleUser.google_id, id: user.id }
        );
        console.log('✅ Google ID linked to existing account');
      }
    } else {
      console.log('🆕 Creating new user:', googleUser.email);

      const insertSql = `
        INSERT INTO user (
          google_id, email, name, username, password, 
          profile_image, is_active, role_id, create_at
        ) VALUES (
          :google_id, :email, :name, :username, :password,
          :profile_image, :is_active, :role_id, :create_at
        )
      `;

      const username = googleUser.email.split('@')[0] + '_' + Date.now();
      const randomPassword = bcrypt.hashSync(Math.random().toString(36), 10);

      const insertResult = await db.query(insertSql, {
        google_id: googleUser.google_id,
        email: googleUser.email,
        name: googleUser.name,
        username: username,
        password: randomPassword,
        profile_image: googleUser.profile_image,
        is_active: 1,
        role_id: 2, // Default role
        create_at: new Date()
      });

      const userId = insertResult[0].insertId;

      await db.query(
        "INSERT INTO user_roles (user_id, role_id) VALUES (:user_id, :role_id)",
        { user_id: userId, role_id: 2 }
      );

      [existingUser] = await db.query("SELECT * FROM user WHERE id = :id", { id: userId });
      user = existingUser[0];
      console.log('✅ New user created successfully');
    }

    // Get role information
    const [roleData] = await db.query(
      "SELECT name as role_name FROM role WHERE id = :role_id",
      { role_id: user.role_id }
    );
    user.role_name = roleData[0]?.role_name;

    // Generate tokens
    delete user.password;
    const obj = {
      profile: user,
      permission: await getPermissionByUser(user.id)
    };

    const accessToken = await getAccessToken(obj);
    const refreshToken = await getRefreshToken({ user_id: user.id });
    await storeRefreshToken(user.id, refreshToken);

    console.log('✅ JWT tokens generated');

    // Log login activity
    try {
      await exports.logLoginActivity({
        user_id: user.id,
        username: user.username,
        ip_address: req.ip || req.headers['x-forwarded-for']?.split(',')[0] || 'Unknown',
        user_agent: req.get('User-Agent') || 'Unknown',
        device_info: JSON.stringify({}),
        location_info: JSON.stringify({}),
        login_time: new Date(),
        status: 'success - Google OAuth'
      });
    } catch (logError) {
      console.error("Failed to log OAuth login:", logError);
    }

    // Redirect to frontend with tokens
    const redirectUrl = `${FRONTEND_URL}/oauth-callback?access_token=${accessToken}&refresh_token=${refreshToken}`;
    console.log('✅ Redirecting to frontend:', redirectUrl);
    res.redirect(redirectUrl);

  } catch (error) {
    console.error("❌ Google OAuth Callback Error:", error);
    res.redirect(`${FRONTEND_URL}/login?error=oauth_failed&message=${encodeURIComponent(error.message)}`);
  }
};

// ==================== APPLE OAUTH ====================

// 3. Apple OAuth Login - Redirect to Apple
exports.appleOAuth = async (req, res) => {
  try {
    const appleAuthUrl = `https://appleid.apple.com/auth/authorize?` +
      `client_id=${process.env.APPLE_CLIENT_ID}` +
      `&redirect_uri=${encodeURIComponent(process.env.APPLE_REDIRECT_URI)}` +
      `&response_type=code id_token` +
      `&scope=name email` +
      `&response_mode=form_post`;

    res.redirect(appleAuthUrl);
  } catch (error) {
    console.error("Apple OAuth Error:", error);
    res.status(500).json({
      error: "Failed to initiate Apple OAuth",
      message: error.message
    });
  }
};

// 4. Apple OAuth Callback - Handle Apple response
exports.appleOAuthCallback = async (req, res) => {
  try {
    const { code, id_token, user } = req.body;

    if (!code || !id_token) {
      return res.redirect(`${FRONTEND_URL}/login?error=no_code`);
    }

    // Decode Apple ID token (simplified - use proper JWT verification in production)
    const jwt = require('jsonwebtoken');
    const decoded = jwt.decode(id_token);

    const appleUser = {
      apple_id: decoded.sub,
      email: decoded.email,
      email_verified: decoded.email_verified === 'true',
      name: user ? JSON.parse(user).name : null
    };

    // Check if user exists
    let sql = "SELECT * FROM user WHERE email = :email OR apple_id = :apple_id";
    let [existingUser] = await db.query(sql, {
      email: appleUser.email,
      apple_id: appleUser.apple_id
    });

    let userRecord;

    if (existingUser.length > 0) {
      // User exists - update apple_id if not set
      userRecord = existingUser[0];

      if (!userRecord.apple_id) {
        await db.query(
          "UPDATE user SET apple_id = :apple_id WHERE id = :id",
          { apple_id: appleUser.apple_id, id: userRecord.id }
        );
      }
    } else {
      // Create new user
      const insertSql = `
        INSERT INTO user (
          apple_id, email, name, username, password, 
          is_active, role_id, create_at
        ) VALUES (
          :apple_id, :email, :name, :username, :password,
          :is_active, :role_id, :create_at
        )
      `;

      const username = appleUser.email.split('@')[0] + '_' + Date.now();
      const randomPassword = bcrypt.hashSync(Math.random().toString(36), 10);

      const insertResult = await db.query(insertSql, {
        apple_id: appleUser.apple_id,
        email: appleUser.email,
        name: appleUser.name?.firstName + ' ' + appleUser.name?.lastName || 'Apple User',
        username: username,
        password: randomPassword,
        is_active: 1,
        role_id: 2, // Default role
        create_at: new Date()
      });

      const userId = insertResult[0].insertId;

      await db.query(
        "INSERT INTO user_roles (user_id, role_id) VALUES (:user_id, :role_id)",
        { user_id: userId, role_id: 2 }
      );

      [existingUser] = await db.query("SELECT * FROM user WHERE id = :id", { id: userId });
      userRecord = existingUser[0];
    }

    // Get role information
    const [roleData] = await db.query(
      "SELECT name as role_name FROM role WHERE id = :role_id",
      { role_id: userRecord.role_id }
    );
    userRecord.role_name = roleData[0]?.role_name;

    // Generate tokens
    delete userRecord.password;
    const obj = {
      profile: userRecord,
      permission: await getPermissionByUser(userRecord.id)
    };

    const accessToken = await getAccessToken(obj);
    const refreshToken = await getRefreshToken({ user_id: userRecord.id });
    await storeRefreshToken(userRecord.id, refreshToken);

    // Log login activity
    try {
      await exports.logLoginActivity({
        user_id: userRecord.id,
        username: userRecord.username,
        ip_address: req.ip || req.headers['x-forwarded-for']?.split(',')[0] || 'Unknown',
        user_agent: req.get('User-Agent') || 'Unknown',
        device_info: JSON.stringify({}),
        location_info: JSON.stringify({}),
        login_time: new Date(),
        status: 'success - Apple OAuth'
      });
    } catch (logError) {
      console.error("Failed to log OAuth login:", logError);
    }

    // Redirect to frontend with tokens
    const redirectUrl = `${FRONTEND_URL}/oauth-callback?access_token=${accessToken}&refresh_token=${refreshToken}`;
    res.redirect(redirectUrl);


  } catch (error) {
    console.error("Apple OAuth Callback Error:", error);
    res.redirect(`${FRONTEND_URL}/login?error=oauth_failed`);
  }
};