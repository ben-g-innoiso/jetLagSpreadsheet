import { render, screen } from "@testing-library/react";
import App from "./App";

test("renders without crashing", () => {
  render(<App />);
  // This is a super basic assertion that will pass if the page renders
  // Adjust the text to something your App actually shows.
  expect(document.body).toBeTruthy();
});
