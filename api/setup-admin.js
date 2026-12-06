import "dotenv/config";
import readline from "node:readline";
import process from "node:process";
import mysql from "mysql2/promise";
import { passwordHash } from "./password.js";

function readSecret(prompt) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("Run npm run setup:admin in an interactive terminal."));
      return;
    }

    let value = "";
    const finish = (error) => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          finish(new Error("Admin setup cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u007f" || character === "\b") {
          value = [...value].slice(0, -1).join("");
        } else if (character >= " ") {
          value += character;
        }
      }
    };

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

async function setupAdministrator() {
  const emailPrompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  let emailInput;
  try {
    emailInput = await new Promise((resolve) =>
      emailPrompt.question("Admin email [admin@pizzahouse.local]: ", resolve)
    );
  } finally {
    emailPrompt.close();
  }
  const email = (emailInput.trim() || "admin@pizzahouse.local").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid email address.");
  }

  const password = await readSecret("Choose admin password (12+ characters): ");
  const confirmation = await readSecret("Confirm admin password: ");
  if (password.length < 12 || password.length > 200) {
    throw new Error("The password must be between 12 and 200 characters.");
  }
  if (password !== confirmation) throw new Error("The passwords did not match.");

  if (!process.env.MYSQL_USER || !process.env.MYSQL_PASSWORD) {
    throw new Error("Set MYSQL_USER and MYSQL_PASSWORD in api/.env first.");
  }
  const connection = await mysql.createConnection({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE || "PizzaHouseDB"
  });

  try {
    const [customers] = await connection.execute(
      "SELECT id FROM customer_accout WHERE email = ?",
      [email]
    );
    if (customers.length) throw new Error("A customer account already uses this email.");
    const [staff] = await connection.execute("SELECT id FROM staff WHERE email = ?", [email]);
    if (staff.length) throw new Error("A staff account already uses this email.");

    const [admins] = await connection.execute("SELECT id, email FROM admin_account ORDER BY id");
    const matchingAdmin = admins.find((admin) => admin.email.toLowerCase() === email);
    if (admins.length && !matchingAdmin) {
      throw new Error("An administrator already exists. Enter that admin's email to set its password.");
    }

    if (matchingAdmin) {
      await connection.execute(
        "UPDATE admin_account SET password_hash = ? WHERE id = ?",
        [passwordHash(password), matchingAdmin.id]
      );
      console.log("Administrator password updated.");
    } else {
      await connection.execute(
        "INSERT INTO admin_account (email, password_hash) VALUES (?, ?)",
        [email, passwordHash(password)]
      );
      console.log(`Administrator account created for ${email}.`);
    }
  } finally {
    await connection.end();
  }
}

setupAdministrator().catch((error) => {
  console.error(`Admin setup failed: ${error.message}`);
  process.exitCode = 1;
});
