import api from '../api/axiosInstance';
import { useState } from 'react';

export default function LoginForm() {
    const [formdata, setFormData] = useState({
        email: '',
        password: ''
    });
    const [error, setError] = useState(null);
    const [message, setMessage] = useState(null);

    const handleChange = (e) => {
        setFormData({ ...formdata, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setMessage(null);

        try {
            await api.post('/users/login', {
                ...formdata,
                email: formdata.email.trim(),
            });
            setMessage('Sikeres bejelentkezés');
        } catch (error) {
            setError(error.response?.data?.error || 'Nem sikerült bejelentkezni. Ellenőrizd az adatokat, majd próbáld újra.');
        }
    };

    return (
        <div className="login-form">
            <h2>Bejelentkezés</h2>
            <form onSubmit={handleSubmit}>
                <div className="form-group">
                    <label htmlFor="email">Email:</label>
                    <input type="email" autoComplete="email" onChange={handleChange} id="email" name="email" required />
                </div>
                <div className="form-group">
                    <label htmlFor="password">Jelszó:</label>
                    <input type="password" autoComplete="current-password" id="password" name="password" required onChange={handleChange} />
                </div>
                <button type="submit">Bejelentkezés</button>
                {error && <p role="alert" style={{ color: 'red' }}>{error}</p>}
                {message && <p role="status" style={{ color: 'green' }}>{message}</p>}
            </form>
            
        </div>
    );
}