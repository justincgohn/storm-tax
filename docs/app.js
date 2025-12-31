// Storm Tax - Main Application

// Global data stores
let nriData = null;
let nfipData = null;
let fredData = null;
let countyList = null;
let selectedCountyFips = null;
let insuranceChart = null;

// Helper to normalize FIPS codes (remove underscores)
function normalizeFips(fips) {
    return fips ? fips.replace('_', '') : fips;
}

// Format currency
function formatCurrency(value) {
    if (value >= 1e9) {
        return '$' + (value / 1e9).toFixed(1) + 'B';
    } else if (value >= 1e6) {
        return '$' + (value / 1e6).toFixed(0) + 'M';
    } else if (value >= 1e3) {
        return '$' + (value / 1e3).toFixed(0) + 'K';
    } else if (value === 0) {
        return 'Minimal';
    }
    return '$' + value.toLocaleString();
}

// DOM Elements
const countySearch = document.getElementById('county-search');
const autocompleteList = document.getElementById('autocomplete-list');
const searchBtn = document.getElementById('search-btn');
const resultsDiv = document.getElementById('results');
const errorDiv = document.getElementById('error');
const exampleBtns = document.querySelectorAll('.example-btn');

// Risk panel elements
const ealValue = document.getElementById('eal-value');
const percentileFill = document.getElementById('percentile-fill');
const percentileText = document.getElementById('percentile-text');
const hazardsList = document.getElementById('hazards-list');

// Insurance panel elements
const chartNote = document.getElementById('chart-note');
const insightCallout = document.getElementById('insight-callout');

// Initialize
async function init() {
    try {
        // Load required data files
        const [nriResponse, fredResponse] = await Promise.all([
            fetch('data/nri_data.json'),
            fetch('data/fred_index.json')
        ]);

        nriData = await nriResponse.json();
        fredData = await fredResponse.json();

        // Try to load NFIP data (optional - may not be available)
        try {
            const nfipResponse = await fetch('data/nfip_data.json');
            if (nfipResponse.ok) {
                nfipData = await nfipResponse.json();
                console.log(`Loaded ${Object.keys(nfipData).length} counties with NFIP data`);
            } else {
                nfipData = {};
                console.log('NFIP data not available');
            }
        } catch (e) {
            nfipData = {};
            console.log('NFIP data not available');
        }

        console.log(`Loaded ${Object.keys(nriData).length} counties with NRI data`);

        // Set up event listeners
        setupEventListeners();

    } catch (error) {
        console.error('Failed to load data:', error);
        showError('Failed to load data. Please refresh the page.');
    }
}

function setupEventListeners() {
    // County search autocomplete
    countySearch.addEventListener('input', handleCountyInput);
    countySearch.addEventListener('focus', () => {
        if (countySearch.value.length >= 2) {
            showAutocomplete(countySearch.value);
        }
    });

    // Close autocomplete when clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.input-group')) {
            autocompleteList.classList.remove('active');
        }
    });

    // Keyboard navigation for autocomplete
    countySearch.addEventListener('keydown', handleAutocompleteKeydown);

    // Search button
    searchBtn.addEventListener('click', handleSearch);

    // Enter key to search
    countySearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !autocompleteList.classList.contains('active')) {
            handleSearch();
        }
    });

    // Example buttons
    exampleBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const county = btn.dataset.county;
            selectedCountyFips = county;

            // Find and display county name from NRI data
            const countyData = nriData[county];
            if (countyData) {
                countySearch.value = countyData.name;
            }

            handleSearch();
        });
    });
}

function handleCountyInput(e) {
    const query = e.target.value.trim();
    selectedCountyFips = null;

    if (query.length < 2) {
        autocompleteList.classList.remove('active');
        return;
    }

    showAutocomplete(query);
}

function showAutocomplete(query) {
    const queryLower = query.toLowerCase();

    // Filter counties from NRI data
    const matches = Object.entries(nriData)
        .filter(([fips, data]) => {
            return data.name.toLowerCase().includes(queryLower);
        })
        .slice(0, 10)
        .map(([fips, data]) => ({ fips, name: data.name }));

    if (matches.length === 0) {
        autocompleteList.classList.remove('active');
        return;
    }

    // Build autocomplete HTML
    autocompleteList.innerHTML = matches.map((c, i) => `
        <div class="autocomplete-item" data-fips="${c.fips}" data-index="${i}">
            <span class="county-name">${c.name}</span>
        </div>
    `).join('');

    // Add click handlers
    autocompleteList.querySelectorAll('.autocomplete-item').forEach(item => {
        item.addEventListener('click', () => {
            const fips = item.dataset.fips;
            const county = nriData[fips];
            if (county) {
                countySearch.value = county.name;
                selectedCountyFips = fips;
            }
            autocompleteList.classList.remove('active');
        });
    });

    autocompleteList.classList.add('active');
}

function handleAutocompleteKeydown(e) {
    if (!autocompleteList.classList.contains('active')) return;

    const items = autocompleteList.querySelectorAll('.autocomplete-item');
    const currentIndex = Array.from(items).findIndex(item => item.classList.contains('selected'));

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
        items.forEach((item, i) => item.classList.toggle('selected', i === nextIndex));
        items[nextIndex].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
        items.forEach((item, i) => item.classList.toggle('selected', i === prevIndex));
        items[prevIndex].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
        e.preventDefault();
        const selectedItem = autocompleteList.querySelector('.autocomplete-item.selected');
        if (selectedItem) {
            selectedItem.click();
        }
    } else if (e.key === 'Escape') {
        autocompleteList.classList.remove('active');
    }
}

function handleSearch() {
    hideError();

    if (!selectedCountyFips) {
        // Try to find county from text
        const searchText = countySearch.value.trim().toLowerCase();
        const match = Object.entries(nriData).find(([fips, data]) =>
            data.name.toLowerCase() === searchText
        );
        if (match) {
            selectedCountyFips = match[0];
        } else {
            showError('Please select a county from the dropdown.');
            return;
        }
    }

    // Get county data
    const countyRisk = nriData[selectedCountyFips];
    if (!countyRisk) {
        showError('No risk data available for this county.');
        return;
    }

    // Display results
    displayResults(selectedCountyFips, countyRisk);
}

function displayResults(fips, riskData) {
    // Render risk panel
    renderRiskPanel(riskData);

    // Render insurance chart
    const countyNfip = nfipData[fips];
    renderInsuranceChart(countyNfip);

    // Render insight callout
    renderInsightCallout(riskData, countyNfip);

    // Show results
    resultsDiv.classList.remove('hidden');

    // Scroll to results
    resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderRiskPanel(riskData) {
    // EAL
    ealValue.textContent = formatCurrency(riskData.eal);

    // Percentile
    const pct = riskData.eal_percentile;
    percentileFill.style.width = pct + '%';

    // Remove old classes
    percentileFill.className = 'percentile-fill';

    // Add color class based on percentile
    if (pct <= 25) {
        percentileFill.classList.add('percentile-low');
        percentileText.textContent = `Lower risk — safer than ${100 - pct}% of US counties`;
    } else if (pct <= 50) {
        percentileFill.classList.add('percentile-below-avg');
        percentileText.textContent = `Below average — safer than ${100 - pct}% of US counties`;
    } else if (pct <= 75) {
        percentileFill.classList.add('percentile-above-avg');
        percentileText.textContent = `Above average — riskier than ${pct}% of US counties`;
    } else if (pct <= 90) {
        percentileFill.classList.add('percentile-high');
        percentileText.textContent = `High risk — riskier than ${pct}% of US counties`;
    } else {
        percentileFill.classList.add('percentile-very-high');
        percentileText.textContent = `Very high risk — riskier than ${pct}% of US counties`;
    }

    // Hazards
    hazardsList.innerHTML = '';
    if (riskData.top_hazards && riskData.top_hazards.length > 0) {
        riskData.top_hazards.forEach(h => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span class="hazard-name">${h.hazard}</span>
                <span class="hazard-eal">${formatCurrency(h.eal)}/yr</span>
            `;
            hazardsList.appendChild(li);
        });
    } else {
        hazardsList.innerHTML = '<li>No significant hazards</li>';
    }
}

function renderInsuranceChart(countyNfip) {
    const ctx = document.getElementById('insurance-chart').getContext('2d');

    // Destroy existing chart
    if (insuranceChart) {
        insuranceChart.destroy();
    }

    // Prepare FRED data as % change from first year
    const fredYears = Object.keys(fredData.values).sort();
    const fredBaseline = fredData.values[fredYears[0]];
    const fredPctChange = {};
    fredYears.forEach(y => {
        fredPctChange[y] = ((fredData.values[y] - fredBaseline) / fredBaseline) * 100;
    });

    let countyYears = [];
    let countyPctChange = {};
    let hasCountyData = false;
    let countyBaseline = null;
    let countyBaselineYear = null;

    if (countyNfip && countyNfip.payouts) {
        countyYears = Object.keys(countyNfip.payouts).sort();
        hasCountyData = countyYears.length > 0;

        if (hasCountyData) {
            // Calculate cumulative payouts over time
            let cumulative = 0;
            const cumulativeByYear = {};
            countyYears.forEach(y => {
                cumulative += countyNfip.payouts[y];
                cumulativeByYear[y] = cumulative;
            });

            // Use first year's cumulative as baseline
            countyBaselineYear = countyYears[0];
            countyBaseline = cumulativeByYear[countyBaselineYear];

            // Only calculate % change if baseline is non-zero
            if (countyBaseline > 0) {
                countyYears.forEach(y => {
                    countyPctChange[y] = ((cumulativeByYear[y] - countyBaseline) / countyBaseline) * 100;
                });
            } else {
                // Find first non-zero year as baseline
                const firstNonZeroYear = countyYears.find(y => cumulativeByYear[y] > 0);
                if (firstNonZeroYear) {
                    countyBaseline = cumulativeByYear[firstNonZeroYear];
                    countyYears.forEach(y => {
                        if (y >= firstNonZeroYear) {
                            countyPctChange[y] = ((cumulativeByYear[y] - countyBaseline) / countyBaseline) * 100;
                        }
                    });
                } else {
                    hasCountyData = false;
                }
            }

            // Check if sparse data
            const totalClaims = Object.values(countyNfip.claim_counts || {}).reduce((a, b) => a + b, 0);
            const totalPayouts = Object.values(countyNfip.payouts).reduce((a, b) => a + b, 0);
            if (totalClaims < 50) {
                chartNote.textContent = 'Based on limited claims data';
            } else {
                chartNote.textContent = `Cumulative flood payouts: ${formatCurrency(totalPayouts)} (${countyYears[0]}-${countyYears[countyYears.length-1]})`;
            }
        }
    }

    if (!hasCountyData) {
        chartNote.textContent = 'Limited flood insurance data for this county. National trend shown for context.';
    }

    // Merge years for x-axis
    const allYears = [...new Set([...fredYears, ...countyYears])].sort();

    // Prepare datasets - both now as % change
    const datasets = [
        {
            label: 'US Insurance Costs (% change)',
            data: allYears.map(y => fredPctChange[y] !== undefined ? Math.round(fredPctChange[y]) : null),
            borderColor: '#9ca3af',
            backgroundColor: 'rgba(156, 163, 175, 0.1)',
            borderWidth: 2,
            borderDash: [5, 5],
            pointRadius: 0,
            yAxisID: 'y',
            tension: 0.3
        }
    ];

    if (hasCountyData) {
        datasets.push({
            label: 'Cumulative Flood Payouts (% change)',
            data: allYears.map(y => countyPctChange[y] !== undefined ? Math.round(countyPctChange[y]) : null),
            borderColor: '#dc2626',
            backgroundColor: 'rgba(220, 38, 38, 0.1)',
            borderWidth: 3,
            pointRadius: 3,
            pointBackgroundColor: '#dc2626',
            yAxisID: 'y1',
            tension: 0.3,
            spanGaps: true
        });
    }

    insuranceChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: allYears,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const val = context.parsed.y;
                            const sign = val >= 0 ? '+' : '';
                            return `${context.dataset.label}: ${sign}${val}%`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    type: 'linear',
                    position: 'left',
                    title: {
                        display: true,
                        text: 'US Insurance',
                        color: '#9ca3af'
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        color: '#9ca3af',
                        callback: function(value) {
                            return (value >= 0 ? '+' : '') + value + '%';
                        }
                    }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Flood Payouts',
                        color: '#dc2626'
                    },
                    grid: {
                        drawOnChartArea: false
                    },
                    ticks: {
                        color: '#dc2626',
                        callback: function(value) {
                            if (value >= 1000) {
                                return (value >= 0 ? '+' : '') + (value/1000) + 'k%';
                            }
                            return (value >= 0 ? '+' : '') + value + '%';
                        }
                    }
                },
                x: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
}

function renderInsightCallout(riskData, countyNfip) {
    const pct = riskData.eal_percentile;
    const highRisk = pct > 50;

    // Determine if payouts are high or low
    let highPayouts = false;
    let hasNfipData = countyNfip && countyNfip.payouts && Object.keys(countyNfip.payouts).length > 0;

    if (hasNfipData) {
        // Get total payouts across all years
        const totalPayouts = Object.values(countyNfip.payouts).reduce((a, b) => a + b, 0);
        const totalClaims = countyNfip.claim_counts ? Object.values(countyNfip.claim_counts).reduce((a, b) => a + b, 0) : 0;

        // Consider high payouts if significant claims history
        highPayouts = totalPayouts > 10000000 || totalClaims > 500;
    }

    let icon, text, className;

    if (highRisk && highPayouts) {
        icon = '⚠️';
        text = 'High risk county with significant flood claim history — insurance costs may be elevated.';
        className = 'insight-warning';
    } else if (highRisk && !highPayouts && hasNfipData) {
        icon = '⚠️';
        text = 'High risk but limited historical payouts — costs may rise as risk materializes.';
        className = 'insight-warning';
    } else if (!highRisk && highPayouts) {
        icon = '';
        text = 'Moderate risk but significant flood claim history in this county.';
        className = '';
    } else if (!highRisk && !hasNfipData) {
        icon = '✓';
        text = 'Lower risk county with limited flood claim history.';
        className = 'insight-good';
    } else {
        icon = '✓';
        text = 'Lower risk county — historical flood payouts have been manageable.';
        className = 'insight-good';
    }

    insightCallout.className = 'insight-callout ' + className;
    insightCallout.innerHTML = `<span class="insight-icon">${icon}</span><span class="insight-text">${text}</span>`;
}

function showError(message) {
    errorDiv.textContent = message;
    errorDiv.classList.remove('hidden');
    resultsDiv.classList.add('hidden');
}

function hideError() {
    errorDiv.classList.add('hidden');
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);
