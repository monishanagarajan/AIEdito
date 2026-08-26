import { Link } from "react-router-dom";
function Login() {
  return (
    <div className="login-page">

      <div className="login-card">

        {/* Logo */}
        <div className="login-logo">
          AI<span>Edito</span>
        </div>

        <h1>Welcome Back</h1>

        <p className="login-subtitle">
          Login to continue editing your documents
        </p>

        {/* Email */}
        <div className="input-group">
          <label>Email Address</label>

          <input
            type="email"
            placeholder="Enter your email"
          />
        </div>

        {/* Password */}
        <div className="input-group">
          <label>Password</label>

          <input
            type="password"
            placeholder="Enter your password"
          />
        </div>

        {/* Remember + Forgot */}
        <div className="login-options">

          <label>
            <input type="checkbox" />
            Remember me
          </label>

          <a href="#">
            Forgot Password?
          </a>

        </div>

        {/* Login */}
        <button className="login-submit">
          Login
        </button>

        {/* Signup */}
        <p className="signup-text">
  Don't have an account?{" "}
  <Link to="/signup">
    Sign Up
  </Link>
</p>

      </div>

    </div>
  );
}

export default Login;