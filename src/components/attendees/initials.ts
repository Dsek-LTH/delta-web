export const getInitials = (name: string) => {
  const words = name.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));

  if (words.length === 1) {
    return Array.from(words[0]).slice(0, 2).join("").toUpperCase();
  }

  return (
    words
      .slice(0, 2)
      .map(
        (word) =>
          Array.from(word).find((char) => /[\p{L}\p{N}]/u.test(char)) ?? "",
      )
      .join("")
      .toUpperCase() || "?"
  );
};
