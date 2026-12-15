import LoginPage from "./login/page";

// The root address is the sign-in page itself, so a visitor sees the form at once instead of a
// loading screen and a second hop. Anyone already signed in is sent on to their own home from there.
export default function Index() {
  return <LoginPage />;
}
