document.addEventListener('DOMContentLoaded', () => {
    const ipAddressSpan = document.getElementById('ip-address');
    const numSubnetsSpan = document.getElementById('num-subnets');
    const subnetMaskInput = document.getElementById('subnet-mask');
    const cidrInput = document.getElementById('cidr');
    const hostsPerSubnetInput = document.getElementById('hosts-per-subnet');
    const netAddressInput = document.getElementById('net-address');
    const firstHostInput = document.getElementById('first-host');
    const lastHostInput = document.getElementById('last-host');
    const broadcastAddressInput = document.getElementById('broadcast-address');
    const checkAnswerBtn = document.getElementById('check-answer');
    const nextQuestionBtn = document.getElementById('next-question');
    const feedbackDiv = document.getElementById('feedback');

    let currentQuestion = {};

    // Helper function to convert CIDR to dotted decimal subnet mask
    function getSubnetMaskFromCIDR(cidr) {
        let mask = [];
        for (let i = 0; i < 4; i++) {
            let n = Math.min(cidr, 8);
            mask.push(256 - Math.pow(2, 8 - n));
            cidr -= n;
        }
        return mask.join('.');
    }

    // Helper function to convert dotted decimal to CIDR (not directly used for question gen, but good to have)
    function getCIDRFromSubnetMask(maskString) {
        const octets = maskString.split('.').map(Number);
        let cidr = 0;
        for (let i = 0; i < octets.length; i++) {
            let octet = octets[i];
            while (octet > 0) {
                if (octet & 128) { // Check if the MSB is 1
                    cidr++;
                }
                octet <<= 1; // Shift left to check next bit
            }
        }
        return `/${cidr}`;
    }

    // Main function to generate a new question
    function generateQuestion() {
        feedbackDiv.textContent = '';
        feedbackDiv.classList.remove('correct', 'incorrect');
        
        // Clear input fields
        const inputElements = document.querySelectorAll('#question-area input[type="text"], #question-area input[type="number"]');
        inputElements.forEach(input => input.value = '');

        // Generate a random Class B or C IP address
        const ipClass = Math.random() < 0.5 ? 'B' : 'C'; // Randomly choose Class B or C
        let ipOctets = [];
        let defaultCIDR;

        if (ipClass === 'B') {
            ipOctets[0] = Math.floor(Math.random() * (191 - 128 + 1)) + 128; // 128-191
            ipOctets[1] = Math.floor(Math.random() * 256);
            ipOctets[2] = 0; // Starting with .0.0 for easier calculation of network address
            ipOctets[3] = 0; // Starting with .0.0 for easier calculation of network address
            defaultCIDR = 16;
        } else { // Class C
            ipOctets[0] = Math.floor(Math.random() * (223 - 192 + 1)) + 192; // 192-223
            ipOctets[1] = Math.floor(Math.random() * 256);
            ipOctets[2] = Math.floor(Math.random() * 256);
            ipOctets[3] = 0; // Starting with .0 for easier calculation of network address
            defaultCIDR = 24;
        }
        const ipAddress = ipOctets.join('.');

        // Generate a random number of subnets by choosing random borrowed bits
        let borrowedBits;
        // For Class B, can borrow 1 to 14 bits (leaving 2 for hosts: 2^2-2 = 2 usable)
        // For Class C, can borrow 1 to 6 bits (leaving 2 for hosts: 2^2-2 = 2 usable)
        // Max borrowed bits are constrained to leave at least 2 host bits for usable hosts
        let maxBorrowedBits = ipClass === 'B' ? (32 - defaultCIDR - 2) : (32 - defaultCIDR - 2); 
        // Ensure maxBorrowedBits is at least 1 for subnetting to occur.
        if (maxBorrowedBits < 1) maxBorrowedBits = 1;

        borrowedBits = Math.floor(Math.random() * maxBorrowedBits) + 1; // Borrow at least 1 bit

        const requiredSubnets = Math.pow(2, borrowedBits);
        
        const newCIDR = defaultCIDR + borrowedBits;
        const newSubnetMask = getSubnetMaskFromCIDR(newCIDR);

        const remainingHostBits = 32 - newCIDR;
        const usableHosts = (Math.pow(2, remainingHostBits) - 2) > 0 ? (Math.pow(2, remainingHostBits) - 2) : 0;

        // Calculate first subnet details
        const ipParts = ipAddress.split('.').map(Number);
        const newMaskParts = newSubnetMask.split('.').map(Number);
        
        let networkAddressOctets = [];
        let blockOctetIndex = -1; // Which octet changes
        let blockValue = 0;

        // Determine the block size and starting point
        for(let i = 0; i < 4; i++) {
            networkAddressOctets[i] = ipParts[i] & newMaskParts[i]; // Bitwise AND to find network address
            // Find the octet where subnetting "starts" (i.e., where the mask is not 255 or 0)
            if (newMaskParts[i] !== 255 && newMaskParts[i] !== 0 && blockOctetIndex === -1) {
                blockOctetIndex = i;
                blockValue = 256 - newMaskParts[i];
            } else if (newMaskParts[i] === 0 && i > 0 && newMaskParts[i-1] !== 0 && blockOctetIndex === -1 && borrowedBits > 0) { 
                // Handles cases where default mask has zeros but we start borrowing in a previous octet (e.g., Class B /16 borrowing into 3rd octet)
                if (newCIDR % 8 !== 0) { // If CIDR is not an exact octet boundary, it means we borrowed into this octet
                    blockOctetIndex = Math.floor(newCIDR / 8);
                    blockValue = 256 - newMaskParts[blockOctetIndex];
                } else if (newCIDR >= 8) { // If CIDR is an exact octet boundary (e.g., /24, /16, /8), block is for the *next* octet
                    blockOctetIndex = newCIDR / 8;
                    blockValue = 256; // Full 256 for the next octet if it was 0
                }
            } else if (blockOctetIndex === -1 && i === 3 && borrowedBits > 0 && newMaskParts[i] !== 255 && newMaskParts[i] !== 0) {
                 // For cases where borrowed bits are only in the last octet (e.g. Class C)
                 blockOctetIndex = i;
                 blockValue = 256 - newMaskParts[i];
            }
        }
        // Fallback for cases where blockOctetIndex wasn't set (e.g., /8, /16, /24 exactly)
        if (blockOctetIndex === -1 && borrowedBits > 0) {
             blockOctetIndex = Math.floor((defaultCIDR + borrowedBits -1) / 8);
             if (blockOctetIndex < 0) blockOctetIndex = 0; // for /8
             blockValue = 256 - newMaskParts[blockOctetIndex];
        } else if (borrowedBits === 0) { // No subnetting, use default values
             blockOctetIndex = 3; // N/A, but to avoid errors later
             blockValue = 0; // N/A
        }

        const networkAddress = networkAddressOctets.join('.');
        
        let firstUsableHost = 'N/A';
        let lastUsableHost = 'N/A';
        let broadcastAddress = 'N/A';

        if (usableHosts > 0) {
            let tempNetOctets = networkAddress.split('.').map(Number);
            
            // Calculate the *next* network address
            let nextNetworkOctets = [...tempNetOctets];
            let carry = false;
            for (let i = 3; i >= 0; i--) {
                if (i === blockOctetIndex) {
                    nextNetworkOctets[i] += blockValue;
                    if (nextNetworkOctets[i] >= 256) {
                        nextNetworkOctets[i] %= 256;
                        carry = true;
                    }
                } else if (carry) {
                    nextNetworkOctets[i]++;
                    if (nextNetworkOctets[i] >= 256) {
                        nextNetworkOctets[i] %= 256;
                        // carry remains true
                    } else {
                        carry = false;
                    }
                }
            }

            // If the blockValue caused a carry beyond the network portion, that's fine for finding broadcast
            // For example 192.168.1.0/26, next is 192.168.1.64.
            // But if 192.168.255.0/26, next is 192.168.255.64.
            // If 172.16.255.0/23 (mask 255.255.254.0), block is 2 (in 3rd octet).
            // Net is 172.16.254.0, next net is 172.16.256.0 which rolls over to 172.17.0.0
            
            // Recalculate next network address more carefully for complex carries
            let calculatedNextNetworkOctets = [...networkAddressOctets];
            let blockChangeOctet = Math.floor((newCIDR - 1) / 8); // The octet where the "last" network bit is
            if (blockChangeOctet < 0) blockChangeOctet = 0; // For /8

            let currentBlockValue = 256 - newMaskParts[blockChangeOctet];
            if (currentBlockValue === 256) currentBlockValue = 1; // If mask part is 0, then block is 1 for that octet
            if (currentBlockValue === 0 && blockChangeOctet < 3) currentBlockValue = 256; // If mask is 255, block is 256 for the NEXT octet
            else if (currentBlockValue === 0) currentBlockValue = 1; // If last octet, mask is 255.0 then block is 1.

            // Find the octet where the block size is applied
            let relevantOctetIndex = -1;
            for(let i = 0; i < 4; i++) {
                if(newMaskParts[i] !== 255) { // Find the first octet that's not 255
                    relevantOctetIndex = i;
                    break;
                }
            }
            if (relevantOctetIndex === -1) relevantOctetIndex = 3; // If mask is 255.255.255.255, means /32, no hosts.

            let blockIncrementValue = 256 - newMaskParts[relevantOctetIndex];
            if (relevantOctetIndex === -1 || blockIncrementValue === 256) { // Covers /8, /16, /24
                if (newCIDR % 8 === 0) { // Exact octet boundary
                    blockIncrementValue = 256; // The next full octet
                    relevantOctetIndex = newCIDR / 8;
                    if (relevantOctetIndex > 3) relevantOctetIndex = 3; // Cap at last octet
                } else { // Subnetting within an octet
                    relevantOctetIndex = Math.floor(newCIDR / 8);
                    blockIncrementValue = 256 - newMaskParts[relevantOctetIndex];
                }
            }


            // The network address calculation (`ipParts[i] & newMaskParts[i]`) ensures we start at the correct network.
            // Now, find the broadcast by figuring out the *next* network address and subtracting 1.
            let nextNetworkCalculationOctets = [...networkAddressOctets]; // Start with current network address
            
            if (blockIncrementValue > 0) { // Ensure there's actual subnetting
                let currentOctetVal = nextNetworkCalculationOctets[relevantOctetIndex];
                currentOctetVal += blockIncrementValue;
                nextNetworkCalculationOctets[relevantOctetIndex] = currentOctetVal;

                // Handle carry-over
                for (let i = relevantOctetIndex; i > 0; i--) {
                    if (nextNetworkCalculationOctets[i] >= 256) {
                        nextNetworkCalculationOctets[i] -= 256; // Keep remainder for current octet
                        nextNetworkCalculationOctets[i-1]++; // Carry to previous octet
                    }
                }
            } else { // No actual block increment (e.g., /31 or /32)
                if (newCIDR === 31) { // 2 hosts, 0 usable. Next network is 2 away.
                    nextNetworkCalculationOctets[3] += 2;
                } else if (newCIDR === 30) { // 4 hosts, 2 usable. Next network is 4 away.
                    nextNetworkCalculationOctets[3] += 4;
                } else { // /32, no next network in terms of block
                    nextNetworkCalculationOctets[3]++; // Dummy increment
                }
            }
           
            // Now subtract 1 from the calculated 'next network address' to get the broadcast address
            let finalBroadcastOctets = [...nextNetworkCalculationOctets];
            finalBroadcastOctets[3]--; // Decrement last octet
            if (finalBroadcastOctets[3] < 0) { // Handle borrow
                finalBroadcastOctets[3] = 255;
                finalBroadcastOctets[2]--;
                if (finalBroadcastOctets[2] < 0) {
                    finalBroadcastOctets[2] = 255;
                    finalBroadcastOctets[1]--;
                    if (finalBroadcastOctets[1] < 0) {
                        finalBroadcastOctets[1] = 255;
                        finalBroadcastOctets[0]--;
                    }
                }
            }
            broadcastAddress = finalBroadcastOctets.join('.');

            // First usable host
            let firstHostOctets = [...networkAddress.split('.').map(Number)];
            firstHostOctets[3]++; 
            firstUsableHost = firstHostOctets.join('.');

            // Last usable host
            let lastHostOctets = [...finalBroadcastOctets];
            lastHostOctets[3]--; 
            lastUsableHost = lastHostOctets.join('.');

            // Special cases for very small subnets where usableHosts might be 0 or 1
            if (usableHosts === 0) {
                firstUsableHost = 'N/A';
                lastUsableHost = 'N/A';
                broadcastAddress = finalBroadcastOctets.join('.'); // Broadcast is still valid
            } else if (usableHosts === 1) { // Only one usable host (e.g., /30 where network.1 is first and last)
                firstUsableHost = networkAddress.split('.').map(Number);
                firstUsableHost[3]++;
                firstUsableHost = firstUsableHost.join('.');
                lastUsableHost = firstUsableHost; // First and last are the same
            }

        } else { // If usableHosts is 0 (e.g., /31 or /32)
            firstUsableHost = 'N/A';
            lastUsableHost = 'N/A';
            if (newCIDR === 32) {
                broadcastAddress = networkAddress; // For /32, network = broadcast
            } else {
                // For /31, network is 192.168.1.0/31, next network is 192.168.1.2. Broadcast is 192.168.1.1
                // This implies next network calculation is key.
                let nextNetworkForBroadcast = [...networkAddress.split('.').map(Number)];
                nextNetworkForBroadcast[3]++;
                broadcastAddress = nextNetworkForBroadcast.join('.');
            }
        }

        currentQuestion = {
            ipAddress: ipAddress,
            numSubnets: requiredSubnets,
            newSubnetMask: newSubnetMask,
            cidr: `/${newCIDR}`,
            hostsPerSubnet: usableHosts,
            networkAddress: networkAddress,
            firstUsableHost: firstUsableHost,
            lastUsableHost: lastUsableHost,
            broadcastAddress: broadcastAddress
        };
        
        // Populate the question display
        ipAddressSpan.textContent = currentQuestion.ipAddress;
        numSubnetsSpan.textContent = currentQuestion.numSubnets;
    }

    function checkAnswer() {
        let allCorrect = true;
        let incorrectFields = [];

        // Check Subnet Mask
        if (subnetMaskInput.value.trim() !== currentQuestion.newSubnetMask) {
            allCorrect = false;
            incorrectFields.push("New Subnet Mask (Dotted Decimal)");
        }
        
        // Check CIDR
        if (cidrInput.value.trim() !== currentQuestion.cidr) {
            allCorrect = false;
            incorrectFields.push("New Subnet Mask (CIDR)");
        }

        // Check Usable Hosts
        const enteredHosts = parseInt(hostsPerSubnetInput.value.trim(), 10);
        if (isNaN(enteredHosts) || enteredHosts !== currentQuestion.hostsPerSubnet) {
            allCorrect = false;
            incorrectFields.push("Usable Hosts per Subnet");
        }

        // Check First Subnet Details
        if (netAddressInput.value.trim() !== currentQuestion.networkAddress) {
            allCorrect = false;
            incorrectFields.push("Network Address");
        }
        if (firstHostInput.value.trim() !== currentQuestion.firstUsableHost) {
            allCorrect = false;
            incorrectFields.push("First Usable Host");
        }
        if (lastHostInput.value.trim() !== currentQuestion.lastUsableHost) {
            allCorrect = false;
            incorrectFields.push("Last Usable Host");
        }
        if (broadcastAddressInput.value.trim() !== currentQuestion.broadcastAddress) {
            allCorrect = false;
            incorrectFields.push("Broadcast Address");
        }

        if (allCorrect) {
            feedbackDiv.textContent = "Correct! Great job!";
            feedbackDiv.classList.remove('incorrect');
            feedbackDiv.classList.add('correct');
        } else {
            feedbackDiv.textContent = `Incorrect. Please review: ${incorrectFields.join(', ')}.`;
            feedbackDiv.classList.remove('correct');
            feedbackDiv.classList.add('incorrect');
        }
    }

    checkAnswerBtn.addEventListener('click', checkAnswer);
    nextQuestionBtn.addEventListener('click', generateQuestion);

    // Generate the first question when the page loads
    generateQuestion();
});