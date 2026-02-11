// if already logged in
if (localStorage.getItem("username")) {
  window.location.href = "/view/chat.html";
}

$("#loginForm").on("submit", async function (e) {
  e.preventDefault();

  const payload = {
    username: this.username.value,
    password: this.password.value
  };

  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  const $msg = $("#msg");

  if (data.status === "success") {
    localStorage.setItem("username", data.data.username);
    window.location.href = "/view/chat.html";
  } else {
    $msg.removeClass("d-none alert-success").addClass("alert-danger").text(data.message || "Login failed");
  }
});
