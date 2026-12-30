import { io } from "socket.io-client";

const url = "http://localhost:5000";

// apne 2 verified users ki details daalo
const userA = { email: "kopabe9811@ofags.com", password: "test1234" };
const userB = { email: "sahod74521@ofags.com", password: "test1234" };

async function login(u) {
  const res = await fetch(`${url}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(u),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Login failed for ${u.email}: ${data.message}`);
  return data; // { user, token }
}

const A = await login(userA);
const B = await login(userB);
console.log(`Logged in: A = id ${A.user.id}, B = id ${B.user.id}`);

const a = io(url, { auth: { token: A.token } });
const b = io(url, { auth: { token: B.token } });

a.on("connect_error", (e) => console.log("A error:", e.message));
b.on("connect_error", (e) => console.log("B error:", e.message));

b.on("new_message", (msg) => console.log("B received:", msg));

a.on("connect", () => {
  setTimeout(() => {
    a.emit(
      "send_message",
      { receiverId: B.user.id, content: "Hello via socket!" },
      (res) => console.log("A ack:", res)
    );
  }, 500);
});

setTimeout(() => process.exit(0), 2000);