$("#signupForm").on("submit", async function (e) {
  e.preventDefault();

  const payload = {
    username: this.username.value,
    firstname: this.firstname.value,
    lastname: this.lastname.value,
    password: this.password.value
  };

  const res = await fetch("/api/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  const $msg = $("#msg");

  if (data.status === "success") {
    $msg.removeClass("d-none alert-danger").addClass("alert-success").text("Signup success. Go login.");
    this.reset();
  } else {
    $msg.removeClass("d-none alert-success").addClass("alert-danger").text(data.message || "Signup failed");
  }
});
