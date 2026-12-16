import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { ChoiceField } from './ChoiceField';

function Harness({ options, initial = '' }: { options: string[]; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ChoiceField
        label="Area"
        options={options}
        value={value}
        onChange={setValue}
        placeholder="Choose one"
        otherLabel="Other area"
        otherInputLabel="Your area"
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('ChoiceField', () => {
  it('selects one of the options', () => {
    render(<Harness options={['Kampala', 'Entebbe']} />);
    fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'Entebbe' } });
    expect(screen.getByTestId('value')).toHaveTextContent('Entebbe');
  });
  it('opens a text box for the other choice and passes what is typed', () => {
    render(<Harness options={['Kampala']} />);
    fireEvent.change(screen.getByLabelText('Area'), { target: { value: '__other__' } });
    fireEvent.change(screen.getByLabelText('Your area'), { target: { value: 'Mukono' } });
    expect(screen.getByTestId('value')).toHaveTextContent('Mukono');
  });
  it('starts on other when the saved value is not in the list', () => {
    render(<Harness options={['Kampala']} initial="Jinja" />);
    expect(screen.getByLabelText('Your area')).toHaveValue('Jinja');
  });
  it('is a plain text box when there are no options', () => {
    render(<Harness options={[]} />);
    expect(screen.getByLabelText('Area').tagName).toBe('INPUT');
  });
});
