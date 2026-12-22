type RadioStoryArgs = {
  checked: boolean;
  disabled: boolean;
  label: string;
  name: string;
  required: boolean;
  value: string;
};

const meta = {
  title: "Primitives/Radio",
  args: {
    checked: false,
    disabled: false,
    label: "Use compact density",
    name: "density",
    required: false,
    value: "compact"
  },
  render: ({ checked, disabled, label, name, required, value }: RadioStoryArgs) => `
    <cindor-radio ${checked ? "checked" : ""} ${disabled ? "disabled" : ""} name="${name}" ${required ? "required" : ""} value="${value}">
      ${label}
    </cindor-radio>
  `
};

export default meta;

export const Default = {};

export const Checked = {
  args: {
    checked: true
  }
};

export const RequiredGroup = {
  render: () => `
    <fieldset>
      <legend>Display density</legend>
      <cindor-radio name="density" required value="compact">Compact</cindor-radio>
      <cindor-radio name="density" value="comfortable">Comfortable</cindor-radio>
    </fieldset>
  `
};
