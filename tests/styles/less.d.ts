/** The part of `less` the tests use. The package comes without types. */
declare module 'less' {
  const less: {
    render(input: string, options: {filename: string}): Promise<{css: string}>;
  };
  export default less;
}
