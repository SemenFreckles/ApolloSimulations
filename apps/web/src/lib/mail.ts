// Email lives in the shared infra package so the worker can send it too.
export { sendMail, mailConfigured, type Mail } from "@apollo/infra";
