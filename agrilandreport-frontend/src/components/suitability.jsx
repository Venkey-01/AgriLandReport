
import React, { useState } from 'react';

const styles = {
	container: {
		maxWidth: '420px',
		margin: '2em auto',
		padding: '2.5em 2em',
		background: 'linear-gradient(135deg, #e8f5e9 0%, #f9fbe7 100%)',
		borderRadius: '18px',
		boxShadow: '0 4px 24px rgba(44, 62, 80, 0.12)',
		border: '1px solid #c8e6c9',
		position: 'relative'
	},
	heading: {
		textAlign: 'center',
		marginBottom: '1.7em',
		color: '#219150',
		fontWeight: 700,
		fontSize: '1.6em',
		letterSpacing: '0.02em',
		textShadow: '0 2px 8px #c8e6c9'
	},
	form: {
		display: 'flex',
		flexDirection: 'column',
		gap: '1.1em',
		marginBottom: '1em'
	},
	input: {
		padding: '0.85em',
		borderRadius: '8px',
		border: '1.5px solid #b2dfdb',
		fontSize: '1.08em',
		background: '#fff',
		transition: 'border-color 0.2s',
		outline: 'none',
		boxShadow: '0 1px 4px rgba(44, 62, 80, 0.04)'
	},
	inputFocus: {
		borderColor: '#219150'
	},
	button: {
		padding: '0.9em',
		borderRadius: '8px',
		border: 'none',
		background: 'linear-gradient(90deg, #43ea7d 0%, #219150 100%)',
		color: '#fff',
		fontWeight: 'bold',
		cursor: 'pointer',
		marginTop: '0.5em',
		fontSize: '1.08em',
		boxShadow: '0 2px 8px #c8e6c9',
		transition: 'background 0.2s, transform 0.2s'
	},
	buttonHover: {
		background: 'linear-gradient(90deg, #219150 0%, #43ea7d 100%)',
		transform: 'scale(1.04)'
	},
	result: {
		marginTop: '2em',
		fontWeight: 'bold',
		textAlign: 'center',
		color: '#219150',
		fontSize: '1.18em',
		letterSpacing: '0.01em',
		minHeight: '2em',
		background: 'rgba(76, 175, 80, 0.07)',
		borderRadius: '8px',
		padding: '0.7em 0'
	},
	icon: {
		fontSize: '2.2em',
		textAlign: 'center',
		display: 'block',
		marginBottom: '0.5em'
	}
};

function Suitability() {
	const [form, setForm] = useState({
		N: '',
		P: '',
		K: '',
		ph: '',
		soil_moisture: '',
		organic_matter: '',
		crop_name: ''
	});

	// Remove auto-fetch on mount; only fill when button is clicked
	const [result, setResult] = useState('');

	const fetchLatestAnalysis = async () => {
		setResult('');
		try {
			const res = await fetch('/api/latest-soil-analysis');
			const json = await res.json();
			setForm({
				N: json.N !== undefined && json.N !== null ? String(json.N) : '',
				P: json.P !== undefined && json.P !== null ? String(json.P) : '',
				K: json.K !== undefined && json.K !== null ? String(json.K) : '',
				ph: json.ph !== undefined && json.ph !== null ? String(json.ph) : '',
				soil_moisture: json.soil_moisture !== undefined && json.soil_moisture !== null ? String(json.soil_moisture) : '',
				organic_matter: json.organic_matter !== undefined && json.organic_matter !== null ? String(json.organic_matter) : '',
				crop_name: ''
			});
		} catch {
			setResult('Error fetching analysis values.');
		}
	};

	// Add a reset button to clear all fields
	const resetForm = () => {
		setForm({
			N: '',
			P: '',
			K: '',
			ph: '',
			soil_moisture: '',
			organic_matter: '',
			crop_name: ''
		});
		setResult('');
	};

	const handleChange = e => {
		// Allow all fields to be changed by user
		setForm({ ...form, [e.target.name]: e.target.value });
	};

	const handleSubmit = async e => {
		e.preventDefault();
		// Validate all fields
		if (!form.crop_name || form.crop_name.trim() === '' || form.crop_name.includes(' ')) {
			setResult('Please enter a valid crop name (no spaces, case-sensitive, e.g. "rice").');
			return;
		}
		const numericFields = ['N', 'P', 'K', 'ph', 'soil_moisture', 'organic_matter'];
		for (const field of numericFields) {
			if (form[field] === '' || isNaN(Number(form[field]))) {
				setResult(`Please enter a valid number for ${field}.`);
				return;
			}
		}
		setResult('Predicting...');
		// Convert numeric fields to numbers before sending
		const payload = {
			...form,
			N: Number(form.N),
			P: Number(form.P),
			K: Number(form.K),
			ph: Number(form.ph),
			soil_moisture: Number(form.soil_moisture),
			organic_matter: Number(form.organic_matter)
		};
		try {
			const res = await fetch('/api/crop-suitability', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const json = await res.json();
			setResult(json.suitability ? `Suitability: ${json.suitability}` : `Error: ${json.error || 'Unknown error'}`);
		} catch {
			setResult('Error connecting to backend.');
		}
	};

		// For hover effects
		const [hoverBtn, setHoverBtn] = useState(false);
		const [hoverFetch, setHoverFetch] = useState(false);

		// Disable submit if any required field is empty or invalid
		const isFormValid = () => {
			if (!form.crop_name || form.crop_name.trim() === '' || form.crop_name.includes(' ')) return false;
			const numericFields = ['N', 'P', 'K', 'ph', 'soil_moisture', 'organic_matter'];
			for (const field of numericFields) {
				if (form[field] === '' || isNaN(Number(form[field]))) return false;
			}
			return true;
		};

		return (
			<div style={styles.container}>
				<span style={styles.icon}>🌾</span>
				<h2 style={styles.heading}>Crop Suitability Prediction</h2>
				<form onSubmit={handleSubmit} style={styles.form}>
					 <input name="N" value={form.N} onChange={handleChange} placeholder="Nitrogen (N)" required style={styles.input} />
					 <input name="P" value={form.P} onChange={handleChange} placeholder="Phosphorus (P)" required style={styles.input} />
					 <input name="K" value={form.K} onChange={handleChange} placeholder="Potassium (K)" required style={styles.input} />
					 <input name="ph" value={form.ph} onChange={handleChange} placeholder="pH" required style={styles.input} />
					 <input name="soil_moisture" value={form.soil_moisture} onChange={handleChange} placeholder="Soil Moisture" required style={styles.input} />
					 <input name="organic_matter" value={form.organic_matter} onChange={handleChange} placeholder="Organic Matter" required style={styles.input} />
					 <input name="crop_name" value={form.crop_name} onChange={handleChange} placeholder="Crop Name" required style={styles.input} />
					<button
						type="submit"
						style={hoverBtn ? { ...styles.button, ...styles.buttonHover } : styles.button}
						onMouseEnter={() => setHoverBtn(true)}
						onMouseLeave={() => setHoverBtn(false)}
						disabled={!isFormValid()}
					>
						🚀 Predict Suitability
					</button>
				</form>
				<button
					style={hoverFetch ? { ...styles.button, ...styles.buttonHover } : styles.button}
					onClick={fetchLatestAnalysis}
					onMouseEnter={() => setHoverFetch(true)}
					onMouseLeave={() => setHoverFetch(false)}
				>
					🔄 Fill from Report
				</button>
				<button
					type="button"
					style={styles.button}
					onClick={e => { e.preventDefault(); resetForm(); }}
				>
					🧹 Reset Form
				</button>
				<div style={styles.result}>{result}</div>
			</div>
		);
}

export default Suitability;
