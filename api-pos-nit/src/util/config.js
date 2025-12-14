// util/config.js
// backend

module.exports = {
  config: {
    app_name: "POS-NIT",
    app_version: "1.0",

    frontend_url: process.env.FRONTEND_URL || "http://localhost:3000",
    image_path: process.env.IMAGE_PATH || "C:/xampp/htdocs/fullstack/",

    db: {
      HOST: process.env.DB_HOST || "localhost",
      USER: process.env.DB_USER || "root",
      PASSWORD: process.env.DB_PASSWORD || "",
      DATABASE: process.env.DB_NAME || "petronas_last3",
      PORT: process.env.DB_PORT || 3306,
    },

    token: {
      access_token_key: process.env.ACCESS_TOKEN_KEY,
      refresh_token_key: process.env.REFRESH_TOKEN_KEY,
    },

    google_oauth: {
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI,
    },
  },
};
