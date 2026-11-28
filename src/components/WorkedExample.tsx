import { useState } from 'react';
import type { BinarySearchTrace, Chapter } from '../data/catalog';

function BinarySearchExample({ example }: { example: BinarySearchTrace }) {
  const { values, steps } = example;
  const [step, setStep] = useState(0);
  const { low, high, mid, explanation } = steps[step];
  return (
    <div className="worked-example">
      <h3>{example.title}</h3>
      <div className="array-row" role="group" aria-label={`Sorted array with indices. Target ${example.target}.`}>
        {values.map((value, index) => (
          <span key={index} className={`array-cell ${index === mid ? 'array-selected' : ''} ${index < low || index > high ? 'array-outside' : ''}`}>
            <small>{index}</small><strong>{value}</strong>
          </span>
        ))}
      </div>
      <div aria-live="polite">
        <p className="trace-meta">Comparison {step + 1} of {steps.length} · Interval [{low}, {high}] · Middle index {mid}</p>
        <p>{explanation}</p>
      </div>
      <div className="trace-actions">
        <button className="button secondary" type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>Previous</button>
        {step < steps.length - 1
          ? <button className="button primary" type="button" onClick={() => setStep(step + 1)}>Next comparison</button>
          : <button className="button primary" type="button" onClick={() => setStep(0)}>Restart trace</button>}
      </div>
    </div>
  );
}

export function WorkedExample({ chapter }: { chapter: Chapter }) {
  const example = chapter.workedExample;
  if (!example) return <p>{chapter.lesson.example}</p>;
  if ('steps' in example) return <BinarySearchExample example={example} />;

  return (
    <div className="worked-example">
      <p>{chapter.lesson.example}</p>
      <div className="example-table-wrap">
        <table className="example-table">
          <caption>{example.title}</caption>
          <thead><tr>{example.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
          <tbody>
            {example.rows.map(([label, ...cells]) => (
              <tr key={label}><th scope="row">{label}</th>{cells.map((cell, index) => <td key={example.headers[index + 1]}>{cell}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
