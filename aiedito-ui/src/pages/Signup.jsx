import { Link } from "react-router-dom";
function Signup() {
  return (
    <div className="signup-page">

      <div className="signup-card">

        {/* Logo */}
        <div className="signup-logo">
          AI<span>Edito</span>
        </div>

        {/* Heading */}
        <h1>Create Your Account</h1>

        <p className="signup-subtitle">
          Start editing your documents with AI
        </p>

        {/* Full Name */}
        <div className="input-group">
          <label>Full Name</label>
          <input
            type="text"
            placeholder="Enter your full name"
          />
        </div>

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
            placeholder="Create your password"
          />
        </div>

        {/* Confirm Password */}
        <div className="input-group">
          <label>Confirm Password</label>
          <input
            type="password"
            placeholder="Confirm your password"
          />
        </div>

        {/* Terms */}
        <div className="terms">
          <input type="checkbox" />
          <span>
            I agree to the Terms & Conditions
          </span>
        </div>

        {/* Create Account */}
        <button className="signup-submit">
          Create Account
        </button>

        {/* Login */}
        <p className="already-account">
  Already have an account?{" "}
  <Link to="/login">
    Login
  </Link>
</p>

      </div>

    </div>
  );
}

export default Signup;