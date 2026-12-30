namespace PickATarget.Services.Requests;

/// <summary>
/// One hour that an archer wants to book, as the page sends it (plan section 3.3).
/// It holds a name and an email, so never log it.
/// </summary>
/// <param name="Date">The day, in London time.</param>
/// <param name="Hour">The start hour, in London time.</param>
/// <param name="Target">The half-target's name, such as <c>2a</c>.</param>
public sealed record BookingRequest(DateOnly Date, int Hour, string Target, string FirstName, string LastName, string Email);
